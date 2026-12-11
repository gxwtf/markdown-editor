/** 深浅色主题：跟随系统，可手动切换并记住选择 */
const STORAGE_KEY = 'gxwtf-md-theme';

function read() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function save(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* file:// 或隐私模式下忽略 */
  }
}

export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  save(theme);
  window.dispatchEvent(new CustomEvent('app:theme-change', { detail: theme }));
  return theme;
}

export function toggleTheme() {
  return setTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

export function initTheme() {
  const saved = read();
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return setTheme(saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light');
}
