/**
 * 广坊姬 AI 帮写（独立 Markdown 编辑器，纯前端）。
 *
 * 登录与 AI 都由主站 https://gxwtf.cn 提供接口（跨域带 Cookie）：
 *   GET  /api/markdown-editor/status  → { loggedIn, userName }
 *   POST /api/markdown-editor/ai      → { success, content }
 *
 * 注意：主站只校验「已登录」，不要求开启 AI 聊天（ai_enabled）。
 * 请求体用 text/plain 发送 JSON 字符串，属于 CORS 简单请求，不会触发预检
 * （主站 Express 的全局 cors 在代理之前处理 OPTIONS，返回的 `*` 不能带 Cookie）。
 */
import { openDialog } from './dialog.js';

export const GXWTF_API_BASE = 'https://gxwtf.cn/api/markdown-editor';
export const GXWTF_LOGIN_URL = 'https://gxwtf.cn/login';

const STATUS_TIMEOUT_MS = 8000;
const WRITE_TIMEOUT_MS = 100_000;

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

/** 请求广坊姬生成 Markdown 内容 */
export async function requestAiWrite(payload, { signal } = {}) {
  const timeout = timeoutController(WRITE_TIMEOUT_MS, signal);
  try {
    const response = await fetch(`${GXWTF_API_BASE}/ai`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(payload),
      signal: timeout.signal,
    });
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
    if (!response.ok || !data?.success) {
      throw new Error(data?.error || '生成失败，请稍后重试');
    }
    const content = typeof data.content === 'string' ? data.content.trim() : '';
    if (!content) throw new Error('广坊姬没有返回内容，请重试');
    return content;
  } catch (error) {
    if (error?.code === 'login_required') throw error;
    if (signal?.aborted) {
      const abortError = new Error('已取消');
      abortError.name = 'AbortError';
      throw abortError;
    }
    if (timeout.didTimeOut()) {
      throw new Error('广坊姬想太久了，请稍后再试');
    }
    if (error instanceof TypeError) {
      throw new Error('无法连接广学五题坊主站，请检查网络后重试');
    }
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

/**
 * 帮写提示词弹窗。
 * @param {{ hasSelection: boolean, request: (args: { instruction: string, signal: AbortSignal }) => Promise<string> }} options
 * @returns {Promise<{ content: string } | { loginRequired: true } | null>}
 */
export function openAiDialog({ hasSelection, request }) {
  return new Promise((resolve) => {
    let busy = false;
    let controller = null;
    let settled = false;

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog ai-dialog" role="dialog" aria-modal="true" aria-labelledby="ai-dialog-title">
        <h2 class="dialog__title" id="ai-dialog-title">广坊姬帮写</h2>
        <p class="dialog__desc"></p>
        <label class="dialog__field">
          <span class="dialog__label">写作要求</span>
          <textarea class="dialog__textarea" rows="4" spellcheck="false"></textarea>
        </label>
        <p class="ai-dialog__error" role="alert"></p>
        <div class="dialog__actions">
          <button class="btn" type="button" data-act="cancel">取消</button>
          <button class="btn btn--primary" type="button" data-act="ok">
            <span class="ai-btn__spinner" hidden aria-hidden="true"></span>
            <span data-ok-label>开始帮写</span>
          </button>
        </div>
      </div>`;

    const dialog = backdrop.querySelector('.dialog');
    const desc = dialog.querySelector('.dialog__desc');
    const textarea = dialog.querySelector('.dialog__textarea');
    const errorEl = dialog.querySelector('.ai-dialog__error');
    const cancelBtn = dialog.querySelector('[data-act="cancel"]');
    const okBtn = dialog.querySelector('[data-act="ok"]');
    const okLabel = dialog.querySelector('[data-ok-label]');
    const spinner = dialog.querySelector('.ai-btn__spinner');

    desc.textContent = hasSelection
      ? '将改写选中的内容。帮写完成后不会自动保存，请手动保存。'
      : '将从光标处续写。帮写完成后不会自动保存，请手动保存。';
    textarea.placeholder = hasSelection
      ? '例如：润色这段文字 / 改得更简洁 / 扩写并补充公式'
      : '例如：续写下一段 / 写一段关于……的内容 / 总结上文';

    const close = (value) => {
      if (settled) return;
      settled = true;
      if (controller) controller.abort();
      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      resolve(value);
    };

    const setBusy = (value) => {
      busy = value;
      textarea.disabled = value;
      cancelBtn.textContent = value ? '停止' : '取消';
      okBtn.disabled = value;
      okLabel.textContent = value ? '正在帮写…' : '开始帮写';
      spinner.hidden = !value;
    };

    const submit = async () => {
      if (busy) return;
      const instruction = textarea.value.trim();
      if (!instruction) {
        errorEl.textContent = '请先告诉广坊姬要写什么';
        textarea.focus();
        return;
      }
      errorEl.textContent = '';
      controller = new AbortController();
      const { signal } = controller;
      setBusy(true);
      try {
        const content = await request({ instruction, signal });
        if (settled) return;
        controller = null;
        close({ content });
      } catch (error) {
        if (settled || signal.aborted) return;
        controller = null;
        setBusy(false);
        if (error?.code === 'login_required') {
          close({ loginRequired: true });
          return;
        }
        errorEl.textContent = error?.message || '生成失败，请稍后重试';
      }
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        submit();
      }
    };

    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close(null);
    });
    cancelBtn.addEventListener('click', () => close(null));
    okBtn.addEventListener('click', () => submit());
    document.addEventListener('keydown', onKeyDown, true);

    document.body.appendChild(backdrop);
    window.requestAnimationFrame(() => textarea.focus());
  });
}
