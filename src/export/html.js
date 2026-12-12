/**
 * 生成可独立打开的 HTML 文档（导出用）。
 * 公式：内联 KaTeX 样式，字体走 CDN（导出文件体积小、离线时降级为系统字体）。
 */
import katex from 'katex';
import katexCssText from 'virtual:katex-css';
import { renderMarkdown, escapeHtml } from '../markdown.js';
import { THEMES } from './themes.js';

const KATEX_CDN = `https://cdn.jsdelivr.net/npm/katex@${katex.version}/dist/fonts/`;

let cachedKatexCss = null;
function katexCss() {
  if (cachedKatexCss) return cachedKatexCss;
  cachedKatexCss = String(katexCssText).replace(/url\(fonts\//g, `url(${KATEX_CDN}`);
  return cachedKatexCss;
}

/**
 * 打印/PDF 用的 @page 规则：页眉（标题）与页脚（页码）各自可选。
 * 部分浏览器会用自带的页眉页脚，记得在打印面板「更多设置」里关掉。
 */
function printPageCss(title, { header, footer } = {}) {
  const boxes = [];
  if (header) {
    boxes.push(`@top-left { content: ${JSON.stringify(title)}; font-size: 9pt; color: #8a8a8a; }`);
  }
  if (footer) {
    boxes.push(`@bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; color: #8a8a8a; }`);
  }
  return `@page { size: A4; margin: 16mm 14mm 18mm; ${boxes.join(' ')} }`;
}

/**
 * @param {object} options
 * @param {string} options.markdown
 * @param {string} options.title
 * @param {string} [options.themeKey]
 * @param {{ header?: boolean, footer?: boolean }} [options.print] 仅在生成 PDF 时传
 * @returns {{ html: string, body: string, needsKatex: boolean }}
 */
export function buildDocument({ markdown, title, themeKey = 'preview', print = null }) {
  const body = renderMarkdown(markdown);
  const theme = THEMES[themeKey] || THEMES.preview;
  const needsKatex = body.includes('class="katex');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${theme.css}
${needsKatex ? katexCss() : ''}
${print ? printPageCss(title, print) : ''}
@media print {
  .markdown-body { max-width: none; padding: 0; }
  .markdown-body pre, .markdown-body table { break-inside: avoid; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3 { break-after: avoid; }
  .markdown-body img { max-width: 100%; }
}
</style>
</head>
<body>
<article class="markdown-body">
${body}
</article>
</body>
</html>
`;

  return { html, body, needsKatex };
}

/** 从文档里取标题：第一个 h1，否则文件名兜底 */
export function documentTitle(markdown, fallback = '未命名文档') {
  const lines = String(markdown || '').split('\n');
  for (const line of lines) {
    const matched = line.match(/^#\s+(.+?)\s*#*\s*$/);
    if (matched) return matched[1].trim().slice(0, 60);
  }
  return fallback;
}

/** 文件名安全化 */
export function safeFileName(name) {
  return (
    String(name || 'document')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || 'document'
  );
}
