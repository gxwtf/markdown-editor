/**
 * Markdown -> HTML（remark 流水线）
 *
 * 支持：GitHub 风格（表格 / 删除线 / 任务列表 / 自动链接 / 脚注）、
 *      标题锚点、emoji 短代码、LaTeX 数学公式、视频链接嵌入。
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkGemoji from 'remark-gemoji';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeHighlight from 'rehype-highlight';
import rehypeSlug from 'rehype-slug';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { mdVideoHandler, remarkVideo } from './markdown/video.js';

const CLASS_ATTR = [
  'className',
  /^hljs/,
  /^language-/,
  /^katex/,
  /^math/,
  'heading-anchor',
  'heading-anchor__mark',
  'task-list-item',
  'contains-task-list',
  'footnotes',
  'md-video',
  'md-video-embed',
];

const schema = {
  ...defaultSchema,
  // 允许 src 使用 data:（Base64 内嵌图片）
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src || []), 'data'],
  },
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
    'iframe',
    'video',
    'source',
  ],
  attributes: {
    ...defaultSchema.attributes,
    // id/class 需要保留：标题锚点、脚注、语法高亮、KaTeX 都靠它们
    '*': [
      ...(defaultSchema.attributes?.['*'] || []),
      CLASS_ATTR,
      'id',
      'role',
      'aria-describedby',
      'aria-hidden',
      'aria-label',
      'data-footnote-ref',
      'data-footnote-backref',
      'data-footnote-backref-idx',
      'data-footnotes',
      'dataFootnoteRef',
      'dataFootnoteBackref',
      'dataFootnotes',
      'ariaDescribedBy',
    ],
    a: [
      ['className', 'heading-anchor', 'heading-anchor__mark', 'data-footnote-backref'],
      'href',
      'title',
      'target',
      'rel',
      'id',
      'aria-label',
      'ariaDescribedBy',
      'dataFootnoteRef',
      'dataFootnoteBackref',
    ],
    img: [...(defaultSchema.attributes?.img || []), 'loading', 'width', 'height'],
    input: [['type', 'checkbox'], 'checked', 'disabled'],
    th: [...(defaultSchema.attributes?.th || []), 'align', 'scope'],
    td: [...(defaultSchema.attributes?.td || []), 'align'],
    // KaTeX 依赖内联 style 定位公式，且内部类名很多（mord / strut / vlist / mfrac…），
    // 这里对 span 放开 className 与 style，否则公式会塌成一行平文本
    span: ['className', 'style', 'aria-hidden'],
    div: ['className', 'style'],
    iframe: [
      'src',
      'title',
      'className',
      'allow',
      'allowFullScreen',
      'allowfullscreen',
      'frameBorder',
      'loading',
      'referrerPolicy',
      'referrerpolicy',
      'width',
      'height',
    ],
    video: ['src', 'controls', 'playsInline', 'playsinline', 'preload', 'poster', 'width', 'height', 'className'],
    source: ['src', 'type'],
  },
};

/**
 * 给 h1~h6 追加锚点链接（href 直接取自标题 id，保证点得动）。
 * 自己写是因为 rehype-autolink-headings 生成的 href 与 rehype-slug 的 id 前缀不一致。
 */
function rehypeHeadingAnchors() {
  const walk = (node, fn) => {
    if (!node || typeof node !== 'object') return;
    fn(node);
    if (Array.isArray(node.children)) node.children.forEach((child) => walk(child, fn));
  };

  return (tree) => {
    walk(tree, (node) => {
      if (node.type !== 'element' || !/^h[1-6]$/.test(node.tagName)) return;
      const id = node.properties?.id;
      if (!id || !Array.isArray(node.children)) return;
      const classes = node.properties?.className;
      if (Array.isArray(classes) && classes.includes('sr-only')) return;
      node.children.push({
        type: 'element',
        tagName: 'a',
        properties: { className: ['heading-anchor'], href: `#${id}`, ariaHidden: 'true', tabIndex: -1 },
        children: [
          {
            type: 'element',
            tagName: 'span',
            properties: { className: ['heading-anchor__mark'] },
            children: [{ type: 'text', value: '#' }],
          },
        ],
      });
    });
  };
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm, { singleTilde: true })
  .use(remarkGemoji)
  .use(remarkMath)
  .use(remarkVideo)
  .use(remarkRehype, { handlers: { mdVideo: mdVideoHandler } })
  .use(rehypeHighlight, { detect: false, ignoreMissing: true })
  .use(rehypeKatex, { throwOnError: false, strict: false })
  .use(rehypeSlug)
  .use(rehypeHeadingAnchors)
  .use(rehypeSanitize, { ...schema, clobberPrefix: '' })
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
