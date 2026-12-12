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
 * @param {object} options
 * @param {string} options.markdown
 * @param {string} options.title
 * @param {string} [options.themeKey]
 * @returns {{ html: string, body: string, needsKatex: boolean }}
 */
export function buildDocument({ markdown, title, themeKey = 'preview' }) {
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
@media print {
  .markdown-body { max-width: none; padding: 0; }
  .markdown-body pre, .markdown-body table { break-inside: avoid; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3 { break-after: avoid; }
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
