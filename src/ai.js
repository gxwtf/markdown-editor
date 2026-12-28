/**
 * 广坊姬 AI 帮写（独立 Markdown 编辑器，纯前端 · 完整版）。
 *
 * 登录与 AI 都由主站 https://gxwtf.cn 提供接口（跨域带 Cookie）：
 *   GET  /api/markdown-editor/status  → { loggedIn, userName }
 *   POST /api/markdown-editor/ai      → SSE 流式：event: delta / done / error
 *
 * 注意：
 * - 主站只校验「已登录」，不要求开启 AI 聊天（ai_enabled）；
 * - 请求体用 text/plain 发送 JSON 字符串，属于 CORS 简单请求，不会触发预检；
 * - 帮写结果只在弹窗中预览，用户点击「插入/替换选区」后才写入编辑器，
 *   且插入后不自动保存，仍需手动保存。
 */
import { openDialog } from './dialog.js';
import { renderMarkdown } from './markdown.js';

export const GXWTF_API_BASE = 'https://gxwtf.cn/api/markdown-editor';
export const GXWTF_LOGIN_URL = 'https://gxwtf.cn/login';

const STATUS_TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 175_000;

function timeoutController(ms, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    didTimeOut: () => timedOut,
    cleanup() {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onAbort);
    },
  };
}

function abortError(message = '已停止生成') {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

/** 查询主站登录态（不要求开启 AI 聊天） */
export async function checkAiLogin() {
  const timeout = timeoutController(STATUS_TIMEOUT_MS);
  try {
    const response = await fetch(`${GXWTF_API_BASE}/status`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: timeout.signal,
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      /* non-json */
    }
    if (!response.ok) {
      throw new Error(data?.error || '无法连接广学五题坊主站，请稍后重试');
    }
    return {
      loggedIn: Boolean(data?.loggedIn),
      userName: typeof data?.userName === 'string' ? data.userName : '',
    };
  } catch (error) {
    if (timeout.didTimeOut()) {
      throw new Error('连接广学五题坊超时，请稍后重试');
    }
    if (error instanceof TypeError) {
      throw new Error('无法连接广学五题坊主站，请检查网络后重试');
    }
    throw error;
  } finally {
    timeout.cleanup();
  }
}

/**
 * 请求广坊姬生成 Markdown 内容（SSE 流式）。
 * @param {object} payload
 * @param {{ signal?: AbortSignal, onDelta?: (fullText: string) => void }} [options]
 * @returns {Promise<string>} 最终清理后的 Markdown 正文
 */
export async function requestAiWrite(payload, { signal, onDelta } = {}) {
  const timeout = timeoutController(WRITE_TIMEOUT_MS, signal);
  let accumulated = '';
  try {
    const response = await fetch(`${GXWTF_API_BASE}/ai`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ ...payload, stream: true }),
      signal: timeout.signal,
    });

    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      let data = null;
      try {
        data = await response.json();
      } catch {
        /* non-json */
      }
      if (response.status === 401 || data?.code === 'login_required') {
        const error = new Error(data?.error || '请先登录广学五题坊主站');
        error.code = 'login_required';
        throw error;
      }
      throw new Error(data?.error || `生成失败（HTTP ${response.status}），请稍后重试`);
    }

    // 兼容服务端忽略 stream 直接返回整个 JSON 的情况
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (!data?.success) throw new Error(data?.error || '生成失败，请稍后重试');
      const content = typeof data.content === 'string' ? data.content.trim() : '';
      if (!content) throw new Error('广坊姬没有返回内容，请重试');
      accumulated = content;
      onDelta?.(content);
      return content;
    }

    if (!response.body) throw new Error('当前浏览器不支持流式读取，请更换浏览器后重试');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalContent = '';
    let streamError = null;

    const handleEvent = (block) => {
      let event = 'message';
      const dataLines = [];
      for (const rawLine of block.split('\n')) {
        const line = rawLine.trimEnd();
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) return;
      let data = null;
      try {
        data = JSON.parse(dataLines.join('\n'));
      } catch {
        return;
      }
      if (event === 'delta' && typeof data?.text === 'string') {
        accumulated += data.text;
        onDelta?.(accumulated);
      } else if (event === 'done') {
        if (typeof data?.content === 'string' && data.content.trim()) {
          finalContent = data.content;
          accumulated = data.content;
          onDelta?.(accumulated);
        }
      } else if (event === 'error') {
        streamError = new Error(data?.error || '生成失败，请稍后重试');
        if (data?.code) streamError.code = data.code;
        streamError.partial = accumulated.trim();
      }
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let sep = buffer.indexOf('\n\n');
      while (sep >= 0) {
        handleEvent(buffer.slice(0, sep));
        buffer = buffer.slice(sep + 2);
        if (streamError) throw streamError;
        sep = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleEvent(buffer);
    if (streamError) throw streamError;

    const result = (finalContent || accumulated).trim();
    if (!result) throw new Error('广坊姬没有返回内容，请重试');
    return result;
  } catch (error) {
    if (error?.code === 'login_required') throw error;
    if (signal?.aborted) {
      const stopped = abortError();
      stopped.partial = accumulated.trim();
      throw stopped;
    }
    if (timeout.didTimeOut()) {
      const timedOutError = new Error('广坊姬想太久了，请稍后再试');
      timedOutError.partial = accumulated.trim();
      throw timedOutError;
    }
    if (error instanceof TypeError) {
      const networkError = new Error('无法连接广学五题坊主站，请检查网络后重试');
      networkError.partial = accumulated.trim();
      throw networkError;
    }
    if (!error?.partial && accumulated.trim()) error.partial = accumulated.trim();
    throw error;
  } finally {
    timeout.cleanup();
  }
}

/** 未登录时点击帮写按钮：提示需要登录，并给出主站登录入口 */
export function showLoginRequiredDialog() {
  return openDialog({
    title: '需要登录',
    desc: '帮写功能仅对已登录广学五题坊主站的用户开放。请先登录后再使用。',
    content:
      `<div class="dialog__hint"><p><a class="ai-login-link" href="${GXWTF_LOGIN_URL}" target="_blank" rel="noopener noreferrer">打开广学五题坊登录页</a></p></div>`,
    confirmText: '知道了',
    cancelText: null,
  });
}

const SELECTION_PROMPTS = [
  ['润色', '润色这段文字，保持原意，使表达更通顺自然。'],
  ['扩写', '扩写这段文字，补充细节与论证，保持原有风格。'],
  ['精简', '精简这段文字，保留核心信息，使表达更简洁。'],
  ['改写', '改写这段文字，使表达更清晰、有条理。'],
];

const CONTINUE_PROMPTS = [
  ['续写', '顺着上文自然续写一段内容。'],
  ['写一段', '根据上下文写一段新的内容。'],
  ['总结', '用简洁的要点总结上文内容。'],
  ['列提纲', '把上文内容整理成 Markdown 提纲。'],
];

/**
 * 帮写弹窗（完整版）：快捷要求、流式预览、源码视图、停止/重新生成/复制/插入。
 * @param {{
 *   hasSelection: boolean,
 *   selection?: string,
 *   request: (args: { instruction: string, signal: AbortSignal, onDelta: (fullText: string) => void }) => Promise<string>
 * }} options
 * @returns {Promise<{ content: string } | { loginRequired: true } | null>}
 */
export function openAiDialog({ hasSelection, selection = '', request }) {
  return new Promise((resolve) => {
    let settled = false;
    let mode = 'idle'; // idle | streaming | result
    let content = '';
    let controller = null;
    let renderTimer = 0;
    let copyTimer = 0;
    let view = 'preview';

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop ai-dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog ai-dialog" role="dialog" aria-modal="true" aria-labelledby="ai-dialog-title">
        <div class="ai-dialog__head">
          <div class="ai-dialog__heading">
            <h2 class="dialog__title" id="ai-dialog-title">广坊姬帮写</h2>
            <p class="ai-dialog__context"></p>
          </div>
          <button class="ai-dialog__close" type="button" data-act="close" aria-label="关闭" title="关闭">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div class="ai-dialog__body">
          <label class="dialog__field ai-dialog__field">
            <span class="dialog__label">写作要求</span>
            <textarea class="dialog__textarea" rows="3" spellcheck="false"></textarea>
          </label>
          <div class="ai-chips" role="group" aria-label="快捷要求"></div>
          <p class="ai-dialog__error" role="alert"></p>
          <section class="ai-result" hidden>
            <div class="ai-result__head">
              <span class="ai-result__status"></span>
              <div class="ai-result__tabs" role="tablist" aria-label="结果视图">
                <button class="ai-tab" type="button" role="tab" data-view="preview">预览</button>
                <button class="ai-tab" type="button" role="tab" data-view="source">Markdown</button>
              </div>
            </div>
            <div class="ai-result__preview md-body" data-preview></div>
            <pre class="ai-result__source" data-source hidden></pre>
          </section>
        </div>
        <div class="ai-dialog__actions dialog__actions" data-actions="idle">
          <button class="btn" type="button" data-act="cancel">取消</button>
          <button class="btn btn--primary" type="button" data-act="submit">开始帮写</button>
        </div>
        <div class="ai-dialog__actions dialog__actions" data-actions="streaming" hidden>
          <span class="ai-stream-hint">正在生成，可随时停止</span>
          <button class="btn" type="button" data-act="stop">停止生成</button>
        </div>
        <div class="ai-dialog__actions dialog__actions" data-actions="result" hidden>
          <button class="btn ai-action-left" type="button" data-act="regenerate">重新生成</button>
          <button class="btn" type="button" data-act="copy">复制</button>
          <button class="btn" type="button" data-act="dismiss">取消</button>
          <button class="btn btn--primary" type="button" data-act="insert">插入</button>
        </div>
      </div>`;

    const dialog = backdrop.querySelector('.ai-dialog');
    const contextEl = dialog.querySelector('.ai-dialog__context');
    const textarea = dialog.querySelector('.dialog__textarea');
    const chipsEl = dialog.querySelector('.ai-chips');
    const errorEl = dialog.querySelector('.ai-dialog__error');
    const resultSection = dialog.querySelector('.ai-result');
    const statusEl = dialog.querySelector('.ai-result__status');
    const previewEl = dialog.querySelector('[data-preview]');
    const sourceEl = dialog.querySelector('[data-source]');
    const tabs = [...dialog.querySelectorAll('.ai-tab')];
    const actionBars = [...dialog.querySelectorAll('[data-actions]')];
    const insertBtn = dialog.querySelector('[data-act="insert"]');
    const copyBtn = dialog.querySelector('[data-act="copy"]');
    const submitBtn = dialog.querySelector('[data-act="submit"]');
    const regenerateBtn = dialog.querySelector('[data-act="regenerate"]');

    const selectionText = String(selection || '').replace(/\s+/g, ' ').trim();
    contextEl.textContent = hasSelection
      ? `将改写选中的内容${selectionText ? `：${selectionText.slice(0, 42)}${selectionText.length > 42 ? '…' : ''}` : ''} · 插入后请手动保存`
      : '将从光标处续写 · 插入后请手动保存';
    if (hasSelection && selectionText) contextEl.title = selectionText.slice(0, 300);
    textarea.placeholder = hasSelection
      ? '例如：润色这段文字 / 改得更简洁 / 扩写并补充公式'
      : '例如：续写下一段 / 写一段关于……的内容 / 总结上文';
    insertBtn.textContent = hasSelection ? '替换选区' : '插入光标处';

    for (const [label, prompt] of hasSelection ? SELECTION_PROMPTS : CONTINUE_PROMPTS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ai-chip';
      chip.textContent = label;
      chip.title = prompt;
      chip.addEventListener('click', () => {
        if (mode === 'streaming') return;
        textarea.value = prompt;
        errorEl.textContent = '';
        textarea.focus();
      });
      chipsEl.appendChild(chip);
    }

    const setActions = (nextMode) => {
      actionBars.forEach((bar) => {
        bar.hidden = bar.dataset.actions !== nextMode;
      });
    };

    const setTabs = () => {
      tabs.forEach((tab) => {
        const active = tab.dataset.view === view;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      previewEl.hidden = view !== 'preview';
      sourceEl.hidden = view !== 'source';
    };

    const renderResult = (streaming = false) => {
      if (!content) {
        resultSection.hidden = true;
        return;
      }
      resultSection.hidden = false;
      sourceEl.textContent = content;
      previewEl.innerHTML = renderMarkdown(content);
      if (streaming) {
        if (view === 'preview') previewEl.scrollTop = previewEl.scrollHeight;
        else sourceEl.scrollTop = sourceEl.scrollHeight;
      }
    };

    const scheduleRender = (immediate = false) => {
      if (immediate) {
        if (renderTimer) {
          window.clearTimeout(renderTimer);
          renderTimer = 0;
        }
        renderResult(mode === 'streaming');
        return;
      }
      if (renderTimer) return;
      renderTimer = window.setTimeout(() => {
        renderTimer = 0;
        renderResult(mode === 'streaming');
      }, 90);
    };

    const resetResult = () => {
      if (renderTimer) {
        window.clearTimeout(renderTimer);
        renderTimer = 0;
      }
      content = '';
      resultSection.hidden = true;
      previewEl.innerHTML = '';
      sourceEl.textContent = '';
    };

    const setTextareaEnabled = (enabled) => {
      textarea.disabled = !enabled;
      submitBtn.disabled = !enabled;
      regenerateBtn.disabled = !enabled;
    };

    const close = (value) => {
      if (settled) return;
      settled = true;
      if (controller) controller.abort();
      if (renderTimer) window.clearTimeout(renderTimer);
      if (copyTimer) window.clearTimeout(copyTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      resolve(value);
    };

    const start = async () => {
      if (mode === 'streaming' || settled) return;
      const instruction = textarea.value.trim();
      if (!instruction) {
        errorEl.textContent = '请先告诉广坊姬要写什么';
        textarea.focus();
        return;
      }

      errorEl.textContent = '';
      content = '';
      mode = 'streaming';
      setTextareaEnabled(false);
      setActions('streaming');
      setTabs();
      resultSection.hidden = false;
      statusEl.textContent = '正在思考…';
      previewEl.innerHTML = `<p class="ai-result__placeholder"><span class="ai-btn__spinner" aria-hidden="true"></span>广坊姬正在思考…</p>`;
      sourceEl.textContent = '';
      previewEl.scrollTop = 0;

      controller = new AbortController();
      const { signal } = controller;
      try {
        const finalText = await request({
          instruction,
          signal,
          onDelta: (text) => {
            if (settled) return;
            content = text;
            statusEl.textContent = '正在生成…';
            scheduleRender();
          },
        });
        if (settled) return;
        controller = null;
        content = finalText || content;
        mode = 'result';
        setTextareaEnabled(true);
        statusEl.textContent = '生成完成';
        scheduleRender(true);
        setActions('result');
      } catch (error) {
        controller = null;
        if (settled) return;
        if (error?.code === 'login_required') {
          close({ loginRequired: true });
          return;
        }
        setTextareaEnabled(true);
        const stopped = error?.name === 'AbortError' || signal.aborted;
        const partial = String(error?.partial || content || '').trim();
        if (partial) {
          content = partial;
          mode = 'result';
          statusEl.textContent = stopped ? '已停止生成' : '生成中断';
          if (!stopped) errorEl.textContent = error?.message || '生成失败，请稍后重试';
          scheduleRender(true);
          setActions('result');
          return;
        }
        mode = 'idle';
        resetResult();
        setActions('idle');
        errorEl.textContent = stopped ? '已停止生成' : error?.message || '生成失败，请稍后重试';
      }
    };

    const stop = () => {
      if (controller) controller.abort();
    };

    const copyResult = async () => {
      if (!content.trim()) return;
      try {
        await navigator.clipboard.writeText(content.trim());
      } catch {
        const helper = document.createElement('textarea');
        helper.value = content.trim();
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        try {
          document.execCommand('copy');
        } catch {
          /* ignore */
        }
        helper.remove();
      }
      copyBtn.textContent = '已复制';
      if (copyTimer) window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyBtn.textContent = '复制';
        copyTimer = 0;
      }, 1500);
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (mode === 'idle' || mode === 'result') start();
      }
    };

    dialog.querySelector('[data-act="close"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-act="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-act="dismiss"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-act="submit"]').addEventListener('click', () => start());
    dialog.querySelector('[data-act="stop"]').addEventListener('click', () => stop());
    dialog.querySelector('[data-act="regenerate"]').addEventListener('click', () => start());
    dialog.querySelector('[data-act="insert"]').addEventListener('click', () => {
      const text = content.trim();
      if (!text) return;
      close({ content: text });
    });
    copyBtn.addEventListener('click', () => copyResult());
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        view = tab.dataset.view;
        setTabs();
        if (content) renderResult(mode === 'streaming');
      });
    });
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop && mode !== 'streaming') close(null);
    });
    document.addEventListener('keydown', onKeyDown, true);

    setActions('idle');
    setTabs();
    document.body.appendChild(backdrop);
    window.requestAnimationFrame(() => textarea.focus());
  });
}
