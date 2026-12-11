/**
 * 入口：先加载 Crepe 的主题（基础排版），再加载本站样式覆盖。
 * 样式顺序在 esbuild 打包后会保留，所以这里的 import 顺序很重要。
 */
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';

import './styles/tokens.css';
import './styles/app.css';
import './styles/content.css';

import { mountApp } from './app.js';

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, { once: true });
} else {
  mountApp();
}
