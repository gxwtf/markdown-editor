/**
 * Markdown → HTML（remark/unified 流水线）
 *
 * 支持：GitHub 风格（表格 / 删除线 / 任务列表 / 自动链接 / 脚注）、标题锚点、
 *      emoji 短代码、LaTeX 数学公式、视频链接嵌入、~下标~ / ^上标^（兼容 pandoc 旧写法）、
 *      原始 HTML（<center> / <u> / <sub> 等，经白名单清洗）。
 * 安全顺序：先 rehype-raw 展开 + sanitize 清洗不可信 HTML，再生成 highlight / KaTeX 等可信 HTML。
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkGemoji from 'remark-gemoji';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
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
  'md-center',
];

const schema = {
  ...defaultSchema,
  // 允许 src 使用 data:（Base64 内嵌图片，由 rehypeSanitizePolicies 限制为安全图片类型）
  protocols: {
    ...defaultSchema.protocols,
    src: [...(defaultSchema.protocols?.src || []), 'data'],
  },
  tagNames: Array.from(new Set([
    ...(defaultSchema.tagNames || []),
    'del',
    's',
    'kbd',
    'mark',
    'sup',
    'sub',
    'u',
    'center',
    'input',
    'hr',
    'figure',
    'figcaption',
    'section',
    'iframe',
    'video',
    'source',
  ])),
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
    // sanitize 在 rehype-katex 之前执行：用户原始 HTML 不允许携带内联 style；
    // KaTeX 生成的 style 属于 sanitize 之后的可信产物，无需在这里放开。
    span: ['className', 'aria-hidden'],
    div: ['className'],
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

function transformLegacyText(text) {
  return text
    .replace(/<center(?:\s[^>]*)?>/gi, '<span class="md-center">')
    .replace(/<\/center>/gi, '</span>')
    // 存量 Markdown 常见的非严格写法：\text{%}（KaTeX 会把 % 当注释）与紧挨着的多块 $$…$$$$…$$
    .replace(/\\text\{%\}/g, '\\text{\\%}')
    .replace(/\$\$\$\$/g, '$$\n\n$$');
}

function transformOutsideInlineCode(line) {
  let out = '';
  let last = 0;
  const re = /(`+)([\s\S]*?)\1/g;
  for (const match of line.matchAll(re)) {
    const index = match.index ?? 0;
    out += transformLegacyText(line.slice(last, index));
    out += match[0];
    last = index + match[0].length;
  }
  out += transformLegacyText(line.slice(last));
  return out;
}

/**
 * 把存量文档的 <center> 改成内联 span，避免 remark 把整段当 raw HTML 块导致里面的 Markdown 不解析。
 * 跳过 fenced code block（``` / ~~~）与行内 code，避免误改示例代码。
 */
function preprocessLegacyHtml(markdown) {
  const lines = markdown.split('\n');
  let fence = null;
  const out = [];
  for (const line of lines) {
    if (!fence) {
      const open = line.match(/^\s{0,3}(`{3,}|~{3,})/);
      if (open) {
        fence = { char: open[1][0], length: open[1].length };
        out.push(line);
        continue;
      }
      out.push(transformOutsideInlineCode(line));
    } else {
      out.push(line);
      const close = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) {
        fence = null;
      }
    }
  }
  return out.join('\n');
}

// 旧语法 ~下标~ / ^上标^：内容仅限公式类字符，禁止空白、中文、全角标点与常见句读，
// 避免同一行出现多个字面量波浪号时（如「1~2分，耗时3~4秒」）被误判成跨词下标。
const SUPSUB_RE = /(?<![\\~])(~)([^\s~^\u3000-\u303f\u4e00-\u9fff\uff00-\uffef，。；：、！？,;:!?]+?)~(?![~])|(?<![\\^])(\^)([^\s~^\u3000-\u303f\u4e00-\u9fff\uff00-\uffef，。；：、！？,;:!?]+?)\^(?!\^)/g;

function splitSubSup(text) {
  const out = [];
  let last = 0;
  for (const match of text.matchAll(SUPSUB_RE)) {
    const index = match.index ?? 0;
    if (index > last) out.push({ type: 'text', value: text.slice(last, index) });
    out.push({
      type: 'mdSubSup',
      tag: match[1] ? 'sub' : 'sup',
      children: [{ type: 'text', value: match[2] ?? match[4] }],
    });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
  return out.length ? out : [{ type: 'text', value: text }];
}

function transformSubSup(children) {
  const out = [];
  for (const child of children) {
    if (child.type === 'text' && typeof child.value === 'string') {
      out.push(...splitSubSup(child.value));
      continue;
    }
    if (
      !['code', 'inlineCode', 'math', 'inlineMath', 'html'].includes(child.type) &&
      Array.isArray(child.children)
    ) {
      child.children = transformSubSup(child.children);
    }
    out.push(child);
  }
  return out;
}

/** 自定义 ~下标~ / ^上标^ 插件（对应 pandoc 的 subscript / superscript 扩展） */
function remarkSubSup() {
  return (tree) => {
    if (Array.isArray(tree.children)) tree.children = transformSubSup(tree.children);
  };
}

function mdSubSupHandler(state, node) {
  return {
    type: 'element',
    tagName: node.tag === 'sub' ? 'sub' : 'sup',
    properties: {},
    children: node.children ? state.all(node) : [],
  };
}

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

/** 只保留受控的 iframe / video，拒绝 raw HTML 注入的可疑嵌入 */
function rehypeSafeEmbeds() {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.children)) {
      node.children = node.children.filter((child) => {
        if (child.type !== 'element') return true;
        const classes = Array.isArray(child.properties?.className) ? child.properties.className : [];
        const src = typeof child.properties?.src === 'string' ? child.properties.src : '';
        if (child.tagName === 'iframe') {
          const safeSrc = /^https:\/\/(?:www\.|m\.)?youtube\.com\/embed\/[\w-]+/i.test(src)
            || /^https:\/\/player\.bilibili\.com\/player\.html\?(?:.*&)?bvid=BV[\w]+/i.test(src);
          return safeSrc && classes.includes('md-video-embed');
        }
        if (child.tagName === 'video') {
          return /^https?:\/\//i.test(src) && classes.includes('md-video');
        }
        return true;
      });
      node.children.forEach(walk);
    }
  };
  return (tree) => walk(tree);
}

const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;

/** 清洗前策略：收紧 data: 图片协议与危险 href，阻断 SVG data URL / 脚本协议 */
function rehypeSanitizePolicies() {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'element' && node.properties) {
      const src = node.properties.src;
      if (typeof src === 'string' && /^\s*data:/i.test(src)) {
        if (node.tagName !== 'img' || !SAFE_DATA_IMAGE.test(src.trim())) {
          delete node.properties.src;
        }
      }
      const href = node.properties.href;
      if (typeof href === 'string' && /^\s*(?:javascript|vbscript|data):/i.test(href)) {
        delete node.properties.href;
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(walk);
  };
  return (tree) => walk(tree);
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm, { singleTilde: false })
  .use(remarkGemoji)
  .use(remarkMath)
  .use(remarkVideo)
  .use(remarkSubSup)
  .use(remarkRehype, {
    allowDangerousHtml: true,
    handlers: {
      mdVideo: mdVideoHandler,
      mdSubSup: mdSubSupHandler,
    },
  })
  .use(rehypeRaw)
  // 先清洗 raw HTML，再执行 highlight / KaTeX 等可信代码生成
  .use(rehypeSafeEmbeds)
  .use(rehypeSanitizePolicies)
  .use(rehypeSanitize, { ...schema, clobberPrefix: '' })
  .use(rehypeHighlight, { detect: false, ignoreMissing: true })
  .use(rehypeKatex, { throwOnError: false, strict: false })
  .use(rehypeSlug)
  .use(rehypeHeadingAnchors)
  .use(rehypeStringify);

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );

/** 把 Markdown 渲染成安全的 HTML 字符串 */
export function renderMarkdown(markdown) {
  try {
    return processor.processSync(preprocessLegacyHtml(markdown)).toString();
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
