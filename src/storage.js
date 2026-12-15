/** 文档保存到浏览器缓存（localStorage） */
const KEY = 'gxwtf-md:doc';
const VERSION = 1;

export function loadDoc() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (typeof data?.markdown !== 'string') return null;
    const mode = data.mode === 'wysiwyg' || data.mode === 'preview' ? data.mode : 'text';
    return {
      markdown: data.markdown,
      mode,
      savedAt: Number(data.savedAt) || 0,
      version: data.version || VERSION,
    };
  } catch {
    return null;
  }
}

export function saveDoc(markdown, mode) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ markdown, mode, savedAt: Date.now(), version: VERSION })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearDoc() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function formatSavedAt(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
