/**
 * Milkdown 侧的「旧语法」下标 / 上标支持。
 *
 * 旧文档（最早由 pandoc 渲染）使用：
 *   H~2~O  → H<sub>2</sub>O
 *   Fe^3+^ → Fe<sup>3+</sup>
 *
 * Crepe 默认的 GFM 会把单波浪号解析成删除线（singleTilde: true），
 * 导致 H~2~O 往返后变成 H~~2~~O。这里在关闭 singleTilde 的同时，
 * 把 ~...~ / ^...^ 解析成自定义 Markdown 节点，再映射为 ProseMirror mark，
 * 从而在所见即所得里显示为真正的 <sub>/<sup>，序列化回 Markdown 时原样输出。
 */
import { $markSchema, $remark } from '@milkdown/kit/utils';

// 与 src/markdown.js 保持一致：内容禁止空白、中文、全角标点与常见句读，
// 避免同一行多个字面量波浪号被跨词误判成下标。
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

/** 自定义 Markdown 节点的序列化 handler；输出与旧文档一致的 ~x~ / ^x^ */
function mdSubSupToMarkdown(node, parent, state, info) {
  const marker = node.tag === 'sub' ? '~' : '^';
  const exit = state.enter('phrasing');
  const value = state.containerPhrasing(
    { type: 'root', children: node.children || [] },
    info
  );
  exit();
  return `${marker}${value}${marker}`;
}

/**
 * remark 插件：向 unified processor 注册 toMarkdown handler（stringify 用），
 * 并返回解析阶段的 AST 转换函数（Milkdown 会用同一插件列表创建 parser 和 stringifier）。
 */
const remarkSubSupPlugin = $remark('mdSubSupRemark', () => function remarkSubSup() {
  const data = this.data();
  data.toMarkdownExtensions ??= [];
  data.toMarkdownExtensions.push({
    handlers: { mdSubSup: mdSubSupToMarkdown },
  });

  return (tree) => {
    if (Array.isArray(tree.children)) tree.children = transformSubSup(tree.children);
  };
});

const subSupMark = $markSchema('md_sub_sup', () => ({
  attrs: {
    tag: { default: 'sub', validate: 'string' },
  },
  parseDOM: [
    { tag: 'sub', getAttrs: () => ({ tag: 'sub' }) },
    { tag: 'sup', getAttrs: () => ({ tag: 'sup' }) },
  ],
  toDOM: (mark) => [mark.attrs.tag === 'sub' ? 'sub' : 'sup', 0],
  parseMarkdown: {
    match: (node) => node.type === 'mdSubSup',
    runner: (state, node, markType) => {
      state.openMark(markType, { tag: node.tag === 'sup' ? 'sup' : 'sub' });
      state.next(node.children || []);
      state.closeMark(markType);
    },
  },
  toMarkdown: {
    match: (mark) => mark.type.name === 'md_sub_sup',
    runner: (state, mark) => {
      state.withMark(mark, 'mdSubSup', undefined, {
        tag: mark.attrs.tag === 'sup' ? 'sup' : 'sub',
      });
    },
  },
}));

export const subSupPlugins = [remarkSubSupPlugin, subSupMark];
