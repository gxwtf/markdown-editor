/** 应用装配：模式切换、分屏、功能区、状态栏、保存/导出/查找 */
import { createTextEditor } from './editor/text.js';
import { createWysiwyg } from './editor/wysiwyg.js';
import { renderMarkdown, countStats } from './markdown.js';
import { buildRibbon } from './ribbon.js';
import { openDialog, toast } from './dialog.js';
import { icon, hydrateIcons } from './icons.js';
import { getTheme, initTheme, toggleTheme } from './theme.js';
import { SAMPLE_DOC } from './sample.js';
import { loadDoc, saveDoc, formatSavedAt } from './storage.js';
import { initAssets, addAsset, resolveAsset, collectAssets } from './assets.js';
import { openFind, closeFind } from './search.js';
import { openExportDialog } from './export/dialog.js';
import { exportHtml, exportMarkdown, exportPdf } from './export/index.js';
import { openImageDialog } from './image-dialog.js';
import { checkAiLogin, requestAiWrite, openAiDialog, showLoginRequiredDialog } from './ai.js';

const $ = (selector) => document.querySelector(selector);

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const HELP_HTML = `
  <p class="dialog__section">快捷键</p>
  <ul class="shortcut-list">
    <li><span>加粗 / 斜体 / 删除线</span><span><kbd>Ctrl</kbd>+<kbd>B</kbd> / <kbd>Ctrl</kbd>+<kbd>I</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd></span></li>
    <li><span>行内代码 / 链接</span><span><kbd>Ctrl</kbd>+<kbd>E</kbd> / <kbd>Ctrl</kbd>+<kbd>K</kbd></span></li>
    <li><span>标题 1~6 / 正文</span><span><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>1~6</kbd> / <kbd>+0</kbd></span></li>
    <li><span>保存 / 查找</span><span><kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>F</kbd></span></li>
    <li><span>撤销 / 重做</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd></span></li>
  </ul>
  <p class="dialog__section">语法速查</p>
  <ul class="shortcut-list">
    <li><span>表格 · 删除线 · 任务列表 · 自动链接 · 脚注</span><span>GitHub 风格</span></li>
    <li><span>标题锚点</span><span>自动生成，悬停可见 #</span></li>
    <li><span>emoji</span><span><kbd>:smile:</kbd> <kbd>:book:</kbd></span></li>
    <li><span>行内公式 / 行间公式</span><span><kbd>$E=mc^2$</kbd> / <kbd>$$ … $$</kbd></span></li>
    <li><span>上下标（兼容旧写法）</span><span><kbd>H~2~O</kbd> <kbd>Fe^3+^</kbd></span></li>
    <li><span>原始 HTML</span><span><kbd>&lt;center&gt;</kbd> <kbd>&lt;u&gt;</kbd>（白名单）</span></li>
    <li><span>视频</span><span>独占一行的 YouTube / Bilibili 链接</span></li>
  </ul>`;

export function mountApp() {
  // 与样式里的窄屏 / 竖屏断点保持一致：命中时手机端把源码和预览拆成两个模式
  const COMPACT_QUERY = '(max-width: 720px), (max-width: 1024px) and (max-aspect-ratio: 1/1)';
  const compactLayout = window.matchMedia(COMPACT_QUERY);
  const isCompactLayout = () => compactLayout.matches;

  const els = {
    body: document.body,
    brandMark: $('#brandMark'),
    aiBtn: $('#aiBtn'),
    themeBtn: $('#themeBtn'),
    helpBtn: $('#helpBtn'),
    ribbonStrip: $('#ribbonStrip'),
    modeSwitch: $('#modeSwitch'),
    workspace: $('#workspace'),
    splitter: $('#splitter'),
    cmHost: $('#cmHost'),
    preview: $('#preview'),
    previewScroll: $('#previewScroll'),
    crepeHost: $('#crepeHost'),
    statusMode: $('#statusMode'),
    statusCounts: $('#statusCounts'),
    saveState: $('#saveState'),
  };

  const saved = loadDoc();
  const savedMode = saved?.mode || 'text';
  const state = {
    // 电脑端没有单独的预览模式，恢复为“纯文本 + 预览”分屏
    mode: !isCompactLayout() && savedMode === 'preview' ? 'text' : savedMode,
    markdown: saved?.markdown ?? SAMPLE_DOC,
    wysiwyg: null,
    switching: false,
    savedAt: saved?.savedAt || 0,
    // AI 帮写结果不自动保存：置为 true 后，自动保存暂停，直到用户手动保存（按钮 / Ctrl+S）
    manualSavePending: false,
    aiBusy: false,
  };

  let textEditor = null;
  let ribbon = null;
  let previewTimer = 0;
  let saveTimer = 0;

  /* ---------------- 外观 ---------------- */
  initTheme();
  hydrateIcons();

  const paintThemeButton = () => {
    const dark = getTheme() === 'dark';
    els.themeBtn.innerHTML = icon(dark ? 'sun' : 'moon', 18);
    els.themeBtn.title = dark ? '切换到浅色' : '切换到深色';
  };
  paintThemeButton();

  els.helpBtn.innerHTML = icon('keyboard', 18);

  els.themeBtn.addEventListener('click', () => {
    toggleTheme();
    paintThemeButton();
  });

  els.helpBtn.addEventListener('click', () => {
    openDialog({
      title: '语法与快捷键',
      content: HELP_HTML,
      confirmText: '知道了',
      cancelText: null,
    });
  });

  /* ---------------- 状态栏 / 保存状态 ---------------- */
  function currentMarkdown() {
    if (state.mode === 'wysiwyg' && state.wysiwyg) return state.wysiwyg.getMarkdown();
    if (state.mode === 'text' && textEditor) return textEditor.getMarkdown();
    return state.markdown;
  }

  function updateStatus(markdown = currentMarkdown()) {
    const stats = countStats(markdown);
    els.statusCounts.textContent = `${stats.words} 字 · ${stats.chars} 字符 · ${stats.lines} 行`;
    els.statusMode.textContent =
      state.mode === 'text'
        ? '纯文本模式'
        : state.mode === 'wysiwyg'
          ? '所见即所得模式'
          : '预览模式';
  }

  function updateSaveState(pending = false) {
    if (!els.saveState) return;
    if (pending) {
      els.saveState.textContent = '未保存';
      els.saveState.dataset.state = 'pending';
      return;
    }
    if (state.savedAt) {
      els.saveState.textContent = `已保存 ${formatSavedAt(state.savedAt)}`;
      els.saveState.dataset.state = 'saved';
    } else {
      els.saveState.textContent = '未保存';
      els.saveState.dataset.state = 'pending';
    }
  }

  function doSave(silent = false) {
    const markdown = currentMarkdown();
    const ok = saveDoc(markdown, state.mode);
    state.savedAt = ok ? Date.now() : 0;
    if (ok) state.manualSavePending = false;
    updateSaveState(!ok);
    if (!silent) {
      toast(ok ? '已保存到浏览器' : '保存失败：浏览器存储不可用', { iconName: ok ? 'check' : 'info' });
    }
    return ok;
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    updateSaveState(true);
    // 帮写插入后需用户手动保存，期间任何编辑也不触发自动保存，直到手动保存成功
    if (state.manualSavePending) return;
    saveTimer = window.setTimeout(() => doSave(true), 800);
  }

  /* ---------------- 预览（remark） ---------------- */
  function renderPreviewNow(markdown) {
    els.preview.innerHTML = renderMarkdown(markdown);
    resolvePreviewImages();
  }

  /** 相对路径的本地图片 → objectURL，保证预览里也能看到 */
  function resolvePreviewImages() {
    els.preview.querySelectorAll('img[src]').forEach((img) => {
      const raw = img.getAttribute('src');
      const url = resolveAsset(raw);
      if (url && img.src !== url) img.src = url;
    });
  }

  function schedulePreview(markdown) {
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => renderPreviewNow(markdown), 80);
  }

  // 预览里的页内链接只滚动预览容器，避免把整个面板滚走
  els.previewScroll.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const raw = link.getAttribute('href').slice(1);
    const id = decodeURIComponent(raw);
    const target = document.getElementById(id);
    if (!target || !els.preview.contains(target)) return;
    event.preventDefault();
    const box = els.previewScroll.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    els.previewScroll.scrollTo({
      top: rect.top - box.top + els.previewScroll.scrollTop - 16,
      behavior: 'smooth',
    });
  });

  // 所见即所得里双击公式 → 弹窗改 LaTeX 源码
  window.addEventListener('md:edit-math', async (event) => {
    const { value, done } = event.detail || {};
    const result = await openDialog({
      title: '编辑公式',
      desc: '使用 LaTeX 语法，例如 \\frac{a}{b} 或 \\sqrt{x^2+y^2}。',
      fields: [{ name: 'tex', label: 'LaTeX 源码', value: value || '' }],
      confirmText: '应用',
    });
    if (result) done(result.tex);
  });

  function onFormat(format) {
    ribbon?.syncFormat(format);
  }

  /* ---------------- 纯文本编辑器 ---------------- */
  textEditor = createTextEditor({
    host: els.cmHost,
    value: state.markdown,
    onChange: (markdown) => {
      state.markdown = markdown;
      if (state.mode === 'text') schedulePreview(markdown);
      updateStatus(markdown);
      scheduleSave();
    },
    onFormat,
  });

  renderPreviewNow(state.markdown);
  updateStatus(state.markdown);
  updateSaveState();

  /* ---------------- 功能区 ---------------- */
  ribbon = buildRibbon(els.ribbonStrip, (command) => {
    execCommand(command);
  });
  ribbon.syncFormat(textEditor.getFormat());

  async function execCommand(command) {
    if (command === 'save') {
      doSave(false);
      return;
    }
    if (command === 'export') {
      await handleExport();
      return;
    }
    if (command === 'search') {
      openFind({
        mode: state.mode,
        textEditor,
        getWysiwyg: () => state.wysiwyg,
        host: state.mode === 'wysiwyg' ? els.crepeHost.parentElement : els.cmHost.parentElement,
      });
      return;
    }

    const editor = state.mode === 'wysiwyg' ? state.wysiwyg : textEditor;
    if (!editor) return;

    if (command === 'link') {
      const result = await openDialog({
        title: '插入链接',
        desc: '选中文字后插入链接，链接会包裹住选中的内容。',
        fields: [{ name: 'href', label: '链接地址', placeholder: 'https://gxwtf.cn' }],
        confirmText: '插入链接',
      });
      if (!result) return;
      const href = result.href.trim();
      if (!href) {
        toast('地址不能为空', { iconName: 'info' });
        return;
      }
      editor.exec(command, { href });
    } else if (command === 'image') {
      await insertImage(editor);
    } else {
      editor.exec(command);
    }

    updateStatus();
    if (state.mode === 'text') schedulePreview(textEditor.getMarkdown());
    scheduleSave();
  }

  /** 插入图片：图床链接 / 本地文件（相对路径，导出打 ZIP）/ Base64 内嵌 */
  async function insertImage(editor) {
    const choice = await openImageDialog();
    if (!choice) return;

    const fileName = choice.file?.name || '';
    const altFromFile = fileName.replace(/\.[^.]+$/, '');
    let src = '';
    let alt = '';

    if (choice.mode === 'url') {
      src = (choice.href || '').trim();
      if (!src) {
        toast('请填写图片地址', { iconName: 'info' });
        return;
      }
      alt = '图片说明';
    } else if (choice.mode === 'file') {
      if (!choice.file) {
        toast('请选择一张图片', { iconName: 'info' });
        return;
      }
      const asset = await addAsset(choice.file);
      src = asset.path;
      alt = altFromFile;
    } else {
      if (!choice.file) {
        toast('请选择一张图片', { iconName: 'info' });
        return;
      }
      src = await fileToDataUrl(choice.file);
      alt = altFromFile;
    }

    editor.exec('image', { href: src, alt });

    const message =
      choice.mode === 'url'
        ? '已插入图片链接'
        : choice.mode === 'file'
          ? '已插入本地图片（导出时可打包进 ZIP）'
          : `已插入 Base64 图片（${formatFileSize(choice.file.size)}）`;
    toast(message, { iconName: 'check', duration: 2400 });
  }

  /* ---------------- 广坊姬 AI 帮写 ---------------- */
  async function handleAiWrite() {
    if (state.aiBusy) return;
    if (state.mode === 'preview') {
      toast('请先切换到编辑模式再使用帮写', { iconName: 'info', duration: 2400 });
      return;
    }
    const editor = state.mode === 'wysiwyg' ? state.wysiwyg : textEditor;
    if (!editor || typeof editor.getAIInput !== 'function') return;

    // 点击帮写按钮不应抢走编辑器的选区
    state.aiBusy = true;
    els.aiBtn.disabled = true;
    try {
      let login;
      try {
        login = await checkAiLogin();
      } catch (error) {
        toast(error?.message || '无法连接广学五题坊主站，请稍后重试', { iconName: 'info', duration: 2800 });
        return;
      }
      if (!login.loggedIn) {
        await showLoginRequiredDialog();
        return;
      }

      const context = editor.getAIInput();
      const result = await openAiDialog({
        hasSelection: Boolean(context.selection.trim()),
        selection: context.selection,
        request: ({ instruction, signal, onDelta }) => requestAiWrite(
          {
            instruction,
            selection: context.selection,
            before: context.before,
            after: context.after,
            mode: state.mode,
          },
          { signal, onDelta }
        ),
      });
      if (!result) return;
      if (result.loginRequired) {
        await showLoginRequiredDialog();
        return;
      }
      if (result.content) applyAiContent(result.content);
    } finally {
      state.aiBusy = false;
      els.aiBtn.disabled = false;
    }
  }

  function applyAiContent(text) {
    const editor = state.mode === 'wysiwyg' ? state.wysiwyg : textEditor;
    if (!editor || typeof editor.insertAI !== 'function') return;

    // 关键：帮写完成后不自动保存，等用户手动保存（Ctrl+S / 保存按钮）
    state.manualSavePending = true;
    window.clearTimeout(saveTimer);
    editor.insertAI(text);
    state.markdown = currentMarkdown();
    if (state.mode === 'text') schedulePreview(state.markdown);
    updateStatus(state.markdown);
    updateSaveState(true);
    toast('帮写已插入，请手动保存', { iconName: 'check', duration: 2600 });
  }

  if (els.aiBtn) {
    // 防止 mousedown 抢走编辑器焦点/选区（ProseMirror 与 CodeMirror 都受益）
    els.aiBtn.addEventListener('mousedown', (event) => event.preventDefault());
    els.aiBtn.addEventListener('click', handleAiWrite);
  }

  /* ---------------- 导出 ---------------- */
  async function handleExport() {
    const markdown = currentMarkdown();
    const assets = collectAssets(markdown);
    const choice = await openExportDialog({ hasAssets: assets.length > 0 });
    if (!choice) return;

    try {
      if (choice.format === 'md') {
        const info = await exportMarkdown({ markdown, zip: choice.zip });
        toast(`已导出 ${info.filename}`, { iconName: 'check', duration: 2200 });
      } else if (choice.format === 'html') {
        const info = await exportHtml({ markdown, theme: choice.theme, zip: choice.zip });
        toast(`已导出 ${info.filename}`, { iconName: 'check', duration: 2200 });
      } else {
        await exportPdf({
          markdown,
          theme: choice.theme,
          header: choice.header,
          footer: choice.footer,
        });
        toast('打印面板已打开：目的地选「另存为 PDF」即可保存', { iconName: 'info', duration: 3200 });
      }
    } catch (error) {
      console.error('[export]', error);
      toast(`导出失败：${error?.message || error}`, { iconName: 'info', duration: 3200 });
    }
  }

  /* ---------------- 模式切换 ---------------- */
  const modeButtons = [...els.modeSwitch.querySelectorAll('[data-mode]')];

  function updateModeSwitch() {
    modeButtons.forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.mode === state.mode));
    });
    els.splitter.setAttribute(
      'aria-orientation',
      window.matchMedia('(max-aspect-ratio: 1/1)').matches ? 'horizontal' : 'vertical'
    );
  }

  async function setMode(requestedMode, { focus = true } = {}) {
    // 电脑端没有独立的预览模式，强制回到“纯文本 + 预览”
    const mode = requestedMode === 'preview' && !isCompactLayout() ? 'text' : requestedMode;
    if (state.mode === mode || state.switching) return;
    if (mode === 'wysiwyg') {
      const md = currentMarkdown();
      const hasRawHtml = /<center|<u\b|<sub\b|<sup\b/i.test(md);
      if (hasRawHtml && !window.confirm('当前文档包含原始 HTML 语法（如 <center>、<u>），所见即所得模式会原样保留标签但不会按富文本显示。仍要切换吗？')) {
        return;
      }
    }
    state.switching = true;

    try {
      // 切换前先把当前模式的文档收拢到 state，再分发到目标视图
      const markdown = currentMarkdown();
      state.markdown = markdown;

      if (mode === 'wysiwyg') {
        state.mode = 'wysiwyg';
        els.body.dataset.mode = 'wysiwyg';
        updateModeSwitch();
        closeFind();

        if (!state.wysiwyg) {
          state.wysiwyg = await createWysiwyg({
            host: els.crepeHost,
            value: markdown,
            onChange: (next) => {
              state.markdown = next;
              updateStatus(next);
              scheduleSave();
            },
            onFormat,
          });
        } else {
          state.wysiwyg.setMarkdown(markdown);
        }
        if (focus) state.wysiwyg.focus();
        onFormat(state.wysiwyg.getFormat());
      } else if (mode === 'text') {
        state.mode = 'text';
        els.body.dataset.mode = 'text';
        updateModeSwitch();
        closeFind();

        textEditor.setMarkdown(markdown);
        textEditor.requestMeasure();
        renderPreviewNow(markdown);
        if (focus) textEditor.focus();
        onFormat(textEditor.getFormat());
      } else {
        // 预览：只读的全屏渲染视图
        state.mode = 'preview';
        els.body.dataset.mode = 'preview';
        updateModeSwitch();
        closeFind();
        renderPreviewNow(markdown);
      }
      updateStatus();
      updateSaveState();
    } catch (error) {
      console.error('[mode] 切换失败', error);
      state.mode = 'text';
      els.body.dataset.mode = 'text';
      updateModeSwitch();
      textEditor.setMarkdown(state.markdown);
      renderPreviewNow(state.markdown);
      toast('所见即所得模式加载失败，已回到纯文本模式', { iconName: 'info', duration: 2600 });
    } finally {
      state.switching = false;
    }
  }

  modeButtons.forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  });

  /* ---------------- 分屏拖动 ---------------- */
  function initSplitter() {
    const { splitter, workspace } = els;
    let dragging = false;
    const isStacked = () => window.matchMedia('(max-aspect-ratio: 1/1)').matches;

    const applyFromPointer = (event) => {
      const rect = workspace.getBoundingClientRect();
      const style = getComputedStyle(workspace);
      const padStart = parseFloat(isStacked() ? style.paddingTop : style.paddingLeft);
      const total = (isStacked() ? rect.height : rect.width) - padStart * 2 - 9;
      const offset = (isStacked() ? event.clientY - rect.top : event.clientX - rect.left) - padStart;
      const percent = Math.min(78, Math.max(22, (offset / total) * 100));
      workspace.style.setProperty('--split', `${percent}%`);
    };

    splitter.addEventListener('pointerdown', (event) => {
      dragging = true;
      splitter.dataset.dragging = 'true';
      els.body.dataset.dragging = 'true';
      splitter.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    splitter.addEventListener('pointermove', (event) => {
      if (dragging) applyFromPointer(event);
    });
    const stop = () => {
      dragging = false;
      delete splitter.dataset.dragging;
      delete els.body.dataset.dragging;
    };
    splitter.addEventListener('pointerup', stop);
    splitter.addEventListener('pointercancel', stop);

    splitter.addEventListener('keydown', (event) => {
      const stepSize = 2;
      const current = parseFloat(getComputedStyle(workspace).getPropertyValue('--split')) || 50;
      const grow = isStacked() ? 'ArrowDown' : 'ArrowRight';
      const shrink = isStacked() ? 'ArrowUp' : 'ArrowLeft';
      if (event.key === grow || event.key === shrink) {
        event.preventDefault();
        const next = Math.min(78, Math.max(22, current + (event.key === grow ? stepSize : -stepSize)));
        workspace.style.setProperty('--split', `${next}%`);
      }
    });
  }

  /** 从窄屏切回电脑端时，独立的预览模式合并回“纯文本 + 预览”分屏 */
  function syncModeWithLayout() {
    if (!isCompactLayout() && state.mode === 'preview') {
      setMode('text', { focus: false });
    }
  }

  const onLayoutChange = () => {
    updateModeSwitch();
    syncModeWithLayout();
  };

  initSplitter();
  updateModeSwitch();
  window.addEventListener('resize', onLayoutChange);
  compactLayout.addEventListener?.('change', onLayoutChange);

  /* ---------------- 快捷键 ---------------- */
  document.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey;
    if (!mod) return;

    if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      doSave(false);
      return;
    }
    if (event.key.toLowerCase() === 'f' && state.mode === 'wysiwyg') {
      event.preventDefault();
      execCommand('search');
    }
  });

  /* ---------------- 启动：恢复上次保存的文档与模式 ---------------- */
  // 先等本地图片从 IndexedDB 读回来，再渲染预览/进所见即所得，避免相对路径图片显示不出来
  initAssets().then(() => {
    renderPreviewNow(currentMarkdown());
    if (state.mode !== 'text') {
      const initialMode = state.mode;
      state.mode = 'text';
      els.body.dataset.mode = 'text';
      updateModeSwitch();
      setMode(initialMode);
    }
  });

  // 便于在控制台/自动化里检查状态
  window.__MD_EDITOR__ = {
    state,
    get text() {
      return textEditor;
    },
    get wysiwyg() {
      return state.wysiwyg;
    },
    exec: execCommand,
    setMode,
    save: () => doSave(false),
    ai: handleAiWrite,
  };
}
