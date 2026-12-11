/** 应用装配：模式切换、分屏、功能区、状态栏、弹窗 */
import { createTextEditor } from './editor/text.js';
import { createWysiwyg } from './editor/wysiwyg.js';
import { renderMarkdown, countStats } from './markdown.js';
import { buildRibbon } from './ribbon.js';
import { openDialog, toast } from './dialog.js';
import { icon, hydrateIcons } from './icons.js';
import { getTheme, initTheme, toggleTheme } from './theme.js';
import { SAMPLE_DOC } from './sample.js';

const $ = (selector) => document.querySelector(selector);

const HELP_HTML = `
  <p class="dialog__section">快捷键</p>
  <ul class="shortcut-list">
    <li><span>加粗 / 斜体 / 删除线</span><span><kbd>Ctrl</kbd>+<kbd>B</kbd> / <kbd>Ctrl</kbd>+<kbd>I</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd></span></li>
    <li><span>行内代码 / 链接</span><span><kbd>Ctrl</kbd>+<kbd>E</kbd> / <kbd>Ctrl</kbd>+<kbd>K</kbd></span></li>
    <li><span>标题 1~6 / 正文</span><span><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>1~6</kbd> / <kbd>+0</kbd></span></li>
    <li><span>撤销 / 重做</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd></span></li>
  </ul>
  <p class="dialog__section">语法速查</p>
  <ul class="shortcut-list">
    <li><span>表格 · 删除线 · 任务列表 · 自动链接 · 脚注</span><span>GitHub 风格</span></li>
    <li><span>标题锚点</span><span>自动生成，悬停可见 #</span></li>
    <li><span>emoji</span><span><kbd>:smile:</kbd> <kbd>:book:</kbd></span></li>
    <li><span>行内公式 / 行间公式</span><span><kbd>$E=mc^2$</kbd> / <kbd>$$ … $$</kbd></span></li>
    <li><span>视频</span><span>独占一行的 YouTube / Bilibili 链接</span></li>
  </ul>`;

export function mountApp() {
  const els = {
    body: document.body,
    brandMark: $('#brandMark'),
    themeBtn: $('#themeBtn'),
    helpBtn: $('#helpBtn'),
    ribbonStrip: $('#ribbonStrip'),
    modeSwitch: $('#modeSwitch'),
    workspace: $('#workspace'),
    splitter: $('#splitter'),
    cmHost: $('#cmHost'),
    preview: $('#preview'),
    crepeHost: $('#crepeHost'),
    statusMode: $('#statusMode'),
    statusCounts: $('#statusCounts'),
  };

  const state = {
    mode: 'text',
    markdown: SAMPLE_DOC,
    wysiwyg: null,
    switching: false,
  };

  let textEditor = null;
  let ribbon = null;
  let previewTimer = 0;

  /* ---------------- 外观 ---------------- */
  initTheme();
  hydrateIcons();
  els.brandMark.innerHTML = icon('logo', 26);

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

  /* ---------------- 状态栏 ---------------- */
  function updateStatus(markdown = currentMarkdown()) {
    const stats = countStats(markdown);
    els.statusCounts.textContent = `${stats.words} 字 · ${stats.chars} 字符 · ${stats.lines} 行`;
    els.statusMode.textContent = state.mode === 'text' ? '纯文本模式' : '所见即所得模式';
  }

  function currentMarkdown() {
    if (state.mode === 'wysiwyg' && state.wysiwyg) return state.wysiwyg.getMarkdown();
    if (textEditor) return textEditor.getMarkdown();
    return state.markdown;
  }

  /* ---------------- 预览（remark） ---------------- */
  const previewScroll = $('#previewScroll');

  function renderPreviewNow(markdown) {
    els.preview.innerHTML = renderMarkdown(markdown);
  }

  // 预览里的页内链接（标题锚点、脚注来回）只滚动预览容器本身。
  // 否则浏览器会把整个 .pane（overflow:hidden 也能被程序滚动）一起滚走，看起来“只渲染半屏”。
  previewScroll.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const raw = link.getAttribute('href').slice(1);
    const id = decodeURIComponent(raw);
    const target = document.getElementById(id);
    if (!target || !els.preview.contains(target)) return;
    event.preventDefault();
    const box = previewScroll.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    previewScroll.scrollTo({
      top: rect.top - box.top + previewScroll.scrollTop - 16,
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

  function schedulePreview(markdown) {
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => renderPreviewNow(markdown), 80);
  }

  function onFormat(format) {
    ribbon?.syncFormat(format);
  }

  /* ---------------- 纯文本编辑器 ---------------- */
  textEditor = createTextEditor({
    host: els.cmHost,
    value: SAMPLE_DOC,
    onChange: (markdown) => {
      state.markdown = markdown;
      if (state.mode === 'text') schedulePreview(markdown);
      updateStatus(markdown);
    },
    onFormat,
  });

  renderPreviewNow(SAMPLE_DOC);
  updateStatus(SAMPLE_DOC);

  /* ---------------- 功能区 ---------------- */
  ribbon = buildRibbon(els.ribbonStrip, (command) => {
    execCommand(command);
  });
  ribbon.syncFormat(textEditor.getFormat());

  async function execCommand(command) {
    const editor = state.mode === 'wysiwyg' ? state.wysiwyg : textEditor;
    if (!editor) return;

    if (command === 'link' || command === 'image') {
      const isLink = command === 'link';
      const result = await openDialog({
        title: isLink ? '插入链接' : '插入图片',
        desc: isLink
          ? '选中文字后插入链接，链接会包裹住选中的内容。'
          : '填入图片地址，支持网络地址或相对路径。',
        fields: isLink
          ? [{ name: 'href', label: '链接地址', placeholder: 'https://gxwtf.cn' }]
          : [
              { name: 'href', label: '图片地址', placeholder: 'https://…/cover.png' },
              { name: 'alt', label: '替代文字', placeholder: '图片说明（可选）' },
            ],
        confirmText: isLink ? '插入链接' : '插入图片',
      });
      if (!result) return;
      const href = result.href.trim();
      if (!href) {
        toast('地址不能为空', { iconName: 'info' });
        return;
      }
      editor.exec(command, { href, alt: result.alt });
    } else {
      editor.exec(command);
    }

    updateStatus();
    if (state.mode === 'text') schedulePreview(textEditor.getMarkdown());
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

  async function setMode(mode) {
    if (state.mode === mode || state.switching) return;
    state.switching = true;

    try {
      if (mode === 'wysiwyg') {
        const markdown = textEditor.getMarkdown();
        state.markdown = markdown;
        state.mode = 'wysiwyg';
        els.body.dataset.mode = 'wysiwyg';
        updateModeSwitch();

        if (!state.wysiwyg) {
          state.wysiwyg = await createWysiwyg({
            host: els.crepeHost,
            value: markdown,
            onChange: (next) => {
              state.markdown = next;
              updateStatus(next);
            },
            onFormat,
          });
        } else {
          state.wysiwyg.setMarkdown(markdown);
        }
        state.wysiwyg.focus();
        onFormat(state.wysiwyg.getFormat());
      } else {
        const markdown = state.wysiwyg ? state.wysiwyg.getMarkdown() : state.markdown;
        state.markdown = markdown;
        state.mode = 'text';
        els.body.dataset.mode = 'text';
        updateModeSwitch();

        textEditor.setMarkdown(markdown);
        textEditor.requestMeasure();
        renderPreviewNow(markdown);
        textEditor.focus();
        onFormat(textEditor.getFormat());
      }
      updateStatus();
    } catch (error) {
      console.error('[mode] 切换失败', error);
      state.mode = 'text';
      els.body.dataset.mode = 'text';
      updateModeSwitch();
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
      const step = 2;
      const current = parseFloat(getComputedStyle(workspace).getPropertyValue('--split')) || 50;
      const grow = isStacked() ? 'ArrowDown' : 'ArrowRight';
      const shrink = isStacked() ? 'ArrowUp' : 'ArrowLeft';
      if (event.key === grow || event.key === shrink) {
        event.preventDefault();
        const next = Math.min(78, Math.max(22, current + (event.key === grow ? step : -step)));
        workspace.style.setProperty('--split', `${next}%`);
      }
    });
  }

  initSplitter();
  updateModeSwitch();
  window.addEventListener('resize', updateModeSwitch);

  // 便于在控制台/自动化里检查状态
  window.__MD_EDITOR__ = {
    state,
    get text() {
      return textEditor;
    },
    exec: execCommand,
    setMode,
  };

  /* ---------------- 保存提示（本期不做持久化） ---------------- */
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      toast('保存功能暂未开放，内容只存在于当前页面', { iconName: 'info', duration: 2200 });
    }
  });
}
