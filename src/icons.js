/**
 * 图标统一来自 icons/*.svg（由 scripts/build-icons.mjs 内联为字符串）。
 * 内联的好处：跟随 currentColor 变色、零额外请求、file:// 下也能用。
 */
import { icons } from './icons.generated.js';

/**
 * @param {string} name 图标名（对应 icons/<name>.svg）
 * @param {number} [size=18] 边长
 * @param {string} [className] 附加 class
 */
export function icon(name, size = 18, className = '') {
  const raw = icons[name];
  if (!raw) {
    console.warn(`[icons] 未找到图标：${name}`);
    return '';
  }
  return raw.replace(
    '<svg',
    `<svg width="${size}" height="${size}" aria-hidden="true" focusable="false"${
      className ? ` class="${className}"` : ''
    }`
  );
}

/** 把 HTML 里声明的 data-icon 占位元素替换成真正的 SVG */
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.iconHydrated === '1') return;
    const size = Number(el.dataset.iconSize) || 18;
    el.innerHTML = icon(el.dataset.icon, size);
    el.dataset.iconHydrated = '1';
  });
}

export { icons };
