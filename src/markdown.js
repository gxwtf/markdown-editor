/**
 * Markdown -> HTML（remark 流水线）
 * 纯文本模式的预览完全走这条链路：remark-parse + GFM + highlight + sanitize
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';

const schema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames || []),
    'del',
    's',
    'kbd',
    'mark',
    'sup',
    'sub',
    'input',
    'hr',
    'figure',
    'figcaption',
    'section',
  ],
  attributes: {
    ...defaultSchema.attributes,
    // 允许语法高亮、任务列表、表格对齐用到的 class 与属性
    '*': [...(defaultSchema.attributes?.['*'] || []), 'className'],
    a: [...(defaultSchema.attributes?.a || []), 'target', 'rel'],
    img: [...(defaultSchema.attributes?.img || []), 'loading', 'width', 'height'],
    input: [['type', 'checkbox'], 'checked', 'disabled'],
    th: [...(defaultSchema.attributes?.th || []), 'align'],
    td: [...(defaultSchema.attributes?.td || []), 'align'],
  },
};

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeHighlight, { detect: false, ignoreMissing: true })
  .use(rehypeSanitize, schema)
  .use(rehypeStringify);

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );

/** 把 Markdown 渲染成安全的 HTML 字符串 */
export function renderMarkdown(markdown) {
  try {
    return processor.processSync(markdown).toString();
  } catch (error) {
    return `<p class="render-error">渲染失败：${escapeHtml(error?.message || error)}</p>`;
  }
}

/** 字数 / 字符数 / 行数（中文按字计，西文按词计） */
export function countStats(text) {
  const cjkRe = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  const cjk = (text.match(cjkRe) || []).length;
  const latin = (text.replace(cjkRe, ' ').match(/[A-Za-z0-9][A-Za-z0-9'’_-]*/g) || []).length;
  return {
    words: cjk + latin,
    chars: text.length,
    lines: text ? text.split('\n').length : 1,
  };
}

export { escapeHtml };
