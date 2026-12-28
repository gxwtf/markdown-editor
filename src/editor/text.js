/**
 * 纯文本编辑器：CodeMirror 6 + Markdown 语法高亮
 * 对外暴露统一接口：getMarkdown / setMarkdown / exec / getFormat / focus
 */
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';

/* ---------------- 配色：全部走 CSS 变量，随主题变化 ---------------- */
const mdHighlight = HighlightStyle.define([
  { tag: tags.heading1, color: 'var(--md-heading)', fontWeight: '700', fontSize: '1.22em' },
  { tag: tags.heading2, color: 'var(--md-heading)', fontWeight: '700', fontSize: '1.12em' },
  { tag: tags.heading3, color: 'var(--md-heading)', fontWeight: '650' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: 'var(--md-heading)', fontWeight: '650' },
  { tag: tags.strong, color: 'var(--md-strong)', fontWeight: '700' },
  { tag: tags.emphasis, color: 'var(--md-em)', fontStyle: 'italic' },
  { tag: tags.strikethrough, color: 'var(--md-strike)', textDecoration: 'line-through' },
  { tag: tags.monospace, color: 'var(--md-code)', fontFamily: 'var(--font-mono)' },
  { tag: tags.link, color: 'var(--md-link)' },
  { tag: tags.url, color: 'var(--md-url)', textDecoration: 'underline', textUnderlineOffset: '2px' },
  { tag: tags.quote, color: 'var(--md-quote)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--md-list)' },
  { tag: tags.contentSeparator, color: 'var(--md-hr)' },
  { tag: tags.processingInstruction, color: 'var(--md-meta)' },
  { tag: tags.labelName, color: 'var(--md-link)' },
  { tag: tags.escape, color: 'var(--md-tag)' },
]);

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--surface)',
    color: 'var(--text)',
    fontSize: 'var(--editor-font-size, 13.2px)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: '1.78',
    paddingBottom: '45vh',
  },
  '.cm-content': { padding: '18px 0 0', caretColor: 'var(--brand)' },
  '.cm-line': { padding: '0 22px 0 14px' },
  '.cm-gutters': {
    backgroundColor: 'var(--surface)',
    color: 'var(--md-meta)',
    borderRight: '1px solid var(--line)',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '38px', padding: '0 10px 0 14px', fontSize: '11.5px' },
  '.cm-activeLine': { backgroundColor: 'var(--surface-2)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--surface-2)', color: 'var(--text-2)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--sel)',
  },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--brand)', borderLeftWidth: '2px' },
  '.cm-placeholder': { color: 'var(--muted)' },
  '.cm-panels': { backgroundColor: 'var(--surface-2)', color: 'var(--text)', fontFamily: 'var(--font-ui)' },
  '.cm-searchMatch': { backgroundColor: 'var(--brand-soft)', outline: '1px solid var(--brand-line)' },
});

/* ---------------- 文本操作工具 ---------------- */
const countMarker = (text, marker) => {
  if (marker === '*') return (text.match(/(?<!\*)\*(?!\*)/g) || []).length;
  if (marker === '**') return (text.match(/\*\*/g) || []).length;
  if (marker === '`') return (text.match(/`/g) || []).length;
  if (marker === '~~') return (text.match(/~~/g) || []).length;
  return text.split(marker).length - 1;
};

function toggleInline(view, marker, sample) {
  const { state } = view;
  const sel = state.selection.main;
  const doc = state.doc;
  const text = doc.sliceString(sel.from, sel.to);
  const before = doc.sliceString(Math.max(0, sel.from - marker.length), sel.from);
  const after = doc.sliceString(sel.to, Math.min(doc.length, sel.to + marker.length));

  if (before === marker && after === marker) {
    view.dispatch({
      changes: [
        { from: sel.from - marker.length, to: sel.from, insert: '' },
        { from: sel.to, to: sel.to + marker.length, insert: '' },
      ],
      selection: { anchor: sel.from - marker.length, head: sel.to - marker.length },
    });
  } else {
    const body = text || sample;
    const insert = `${marker}${body}${marker}`;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert },
      selection: { anchor: sel.from + marker.length, head: sel.from + marker.length + body.length },
    });
  }
  view.focus();
}

function insertText(view, text, cursorOffset = text.length) {
  const sel = view.state.selection.main;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: text },
    selection: { anchor: sel.from + cursorOffset },
  });
  view.focus();
}

function insertLink(view, href) {
  const { state } = view;
  const sel = state.selection.main;
  const text = state.sliceDoc(sel.from, sel.to) || '链接文字';
  const insert = `[${text}](${href})`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: { anchor: sel.from + insert.length },
  });
  view.focus();
}

function insertImage(view, href, alt = '') {
  const { state } = view;
  const sel = state.selection.main;
  const insert = `![${alt || '图片说明'}](${href})`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: { anchor: sel.from + insert.length },
  });
  view.focus();
}

function toggleLinePrefix(view, detect, prefixFor) {
  const { state } = view;
  const sel = state.selection.main;
  const first = state.doc.lineAt(sel.from);
  const last = state.doc.lineAt(sel.to);
  const lines = [];
  for (let n = first.number; n <= last.number; n += 1) lines.push(state.doc.line(n));

  const allMatch = lines.every((line) => detect.test(line.text));
  const changes = lines.map((line, index) => {
    if (allMatch) {
      const matched = line.text.match(detect);
      return { from: line.from, to: line.from + matched[0].length, insert: '' };
    }
    return { from: line.from, insert: prefixFor(index) };
  });

  view.dispatch({ changes });
  view.focus();
}

function setHeading(view, level) {
  const { state } = view;
  const sel = state.selection.main;
  const line = state.doc.lineAt(sel.head);
  const matched = line.text.match(/^(#{1,6})\s+/);
  const marker = level > 0 ? `${'#'.repeat(level)} ` : '';

  if (level === 0) {
    if (matched) view.dispatch({ changes: { from: line.from, to: line.from + matched[0].length, insert: '' } });
  } else {
    view.dispatch({
      changes: { from: line.from, to: line.from + (matched ? matched[0].length : 0), insert: marker },
    });
  }
  view.focus();
}

function insertBlock(view, block) {
  const { state } = view;
  const sel = state.selection.main;
  const line = state.doc.lineAt(sel.head);
  const lead = sel.head === line.from ? '' : '\n';
  const insert = `${lead}${block}`;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: { anchor: sel.from + insert.length },
  });
  view.focus();
}

function wrapBlock(view, fence, sample) {
  const { state } = view;
  const sel = state.selection.main;
  const text = state.sliceDoc(sel.from, sel.to) || sample;
  const atLineStart = state.doc.lineAt(sel.from).from === sel.from;
  const lead = atLineStart ? '' : '\n';
  const insert = `${lead}${fence}\n${text}\n${fence}`;
  const innerStart = sel.from + lead.length + fence.length + 1;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: { anchor: innerStart, head: innerStart + text.length },
  });
  view.focus();
}

function clearFormat(view) {
  const { state } = view;
  const sel = state.selection.main;
  if (sel.empty) {
    const line = state.doc.lineAt(sel.head);
    const cleaned = stripMarkdown(line.text);
    view.dispatch({ changes: { from: line.from, to: line.to, insert: cleaned } });
    view.focus();
    return;
  }
  const cleaned = stripMarkdown(state.sliceDoc(sel.from, sel.to));
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: cleaned },
    selection: { anchor: sel.from, head: sel.from + cleaned.length },
  });
  view.focus();
}

function stripMarkdown(text) {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '');
}

const TABLE_TEMPLATE = [
  '| 列 1 | 列 2 | 列 3 |',
  '| --- | --- | --- |',
  '| 内容 | 内容 | 内容 |',
].join('\n');

/* ---------------- 命令表 ---------------- */
const COMMANDS = {
  undo: (view) => undo(view),
  redo: (view) => redo(view),
  bold: (view) => toggleInline(view, '**', '粗体'),
  italic: (view) => toggleInline(view, '*', '斜体'),
  strike: (view) => toggleInline(view, '~~', '删除线'),
  'inline-code': (view) => toggleInline(view, '`', 'code'),
  link: (view, payload) => insertLink(view, payload?.href || 'https://gxwtf.cn'),
  image: (view, payload) => insertImage(view, payload?.href || '', payload?.alt || ''),
  'bullet-list': (view) => toggleLinePrefix(view, /^\s*[-*+]\s+/, () => '- '),
  'ordered-list': (view) => toggleLinePrefix(view, /^\s*\d+[.)]\s+/, (index) => `${index + 1}. `),
  'task-list': (view) => toggleLinePrefix(view, /^\s*[-*+]\s+\[[ xX]\]\s+/, () => '- [ ] '),
  quote: (view) => toggleLinePrefix(view, /^\s*>\s?/, () => '> '),
  h1: (view) => setHeading(view, 1),
  h2: (view) => setHeading(view, 2),
  h3: (view) => setHeading(view, 3),
  h4: (view) => setHeading(view, 4),
  h5: (view) => setHeading(view, 5),
  h6: (view) => setHeading(view, 6),
  paragraph: (view) => setHeading(view, 0),
  hr: (view) => insertBlock(view, '---\n'),
  table: (view) => insertBlock(view, `${TABLE_TEMPLATE}\n`),
  'code-block': (view) => wrapBlock(view, '```', '// 在这里写代码'),
  'clear-format': (view) => clearFormat(view),
};

/* ---------------- 当前格式（用于按钮高亮） ---------------- */
function readFormat(view) {
  const { state } = view;
  const sel = state.selection.main;
  const line = state.doc.lineAt(sel.head);
  const beforeLine = state.sliceDoc(line.from, sel.head);
  const afterLine = state.sliceDoc(sel.head, line.to);

  const wrapped = (marker) =>
    countMarker(beforeLine, marker) % 2 === 1 && countMarker(afterLine, marker) % 2 === 1;

  const heading = Number((line.text.match(/^(#{1,6})\s/) || [])[1]?.length || 0);
  const task = /^\s*[-*+]\s+\[[ xX]\]\s+/.test(line.text);
  const ul = !task && /^\s*[-*+]\s+/.test(line.text);
  const ol = /^\s*\d+[.)]\s+/.test(line.text);

  return {
    bold: wrapped('**'),
    italic: wrapped('*') && !wrapped('**'),
    strike: wrapped('~~'),
    code: wrapped('`'),
    heading,
    ul,
    ol,
    task,
    quote: /^\s*>\s?/.test(line.text),
    link: false,
  };
}

/* ---------------- 对外工厂 ---------------- */
export function createTextEditor({ host, value = '', onChange, onFormat }) {
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        EditorState.tabSize.of(2),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown 源码编辑器', spellcheck: 'false' }),
        markdown({ base: markdownLanguage, addKeymap: true }),
        syntaxHighlighting(mdHighlight),
        editorTheme,
        highlightActiveLine(),
        highlightSelectionMatches(),
        cmPlaceholder('在这里写 Markdown，右侧会实时预览……'),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange?.(update.state.doc.toString());
          if (update.docChanged || update.selectionSet) onFormat?.(readFormat(update.view));
        }),
        keymap.of([
          { key: 'Mod-b', run: (v) => (COMMANDS.bold(v), true) },
          { key: 'Mod-i', run: (v) => (COMMANDS.italic(v), true) },
          { key: 'Mod-Shift-x', run: (v) => (COMMANDS.strike(v), true) },
          { key: 'Mod-e', run: (v) => (COMMANDS['inline-code'](v), true) },
          { key: 'Mod-k', run: (v) => (COMMANDS.link(v), true) },
          { key: 'Mod-Alt-1', run: (v) => (COMMANDS.h1(v), true) },
          { key: 'Mod-Alt-2', run: (v) => (COMMANDS.h2(v), true) },
          { key: 'Mod-Alt-3', run: (v) => (COMMANDS.h3(v), true) },
          { key: 'Mod-Alt-0', run: (v) => (COMMANDS.paragraph(v), true) },
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
      ],
    }),
  });

  const api = {
    view,
    getMarkdown: () => view.state.doc.toString(),
    setMarkdown(markdownText) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: markdownText },
        selection: { anchor: 0 },
        scrollIntoView: true,
      });
    },
    /** 给 AI 帮写用的上下文：选中内容 + 光标前后各一段（字符数限长，避免请求过大） */
    getAIInput() {
      const sel = view.state.selection.main;
      const doc = view.state.doc;
      const limit = 6000;
      return {
        selection: doc.sliceString(sel.from, sel.to).slice(0, 4000),
        before: doc.sliceString(Math.max(0, sel.from - limit), sel.from),
        after: doc.sliceString(sel.to, Math.min(doc.length, sel.to + limit)),
      };
    },
    /** 把 AI 生成的内容插入到当前选区/光标位置（空选区即插入到光标处） */
    insertAI(text) {
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: text },
        selection: { anchor: sel.from + text.length },
        scrollIntoView: true,
      });
      view.focus();
    },
    exec(command, payload) {
      const handler = COMMANDS[command];
      if (!handler) return false;
      handler(view, payload);
      return true;
    },
    getFormat: () => readFormat(view),
    focus: () => view.focus(),
    requestMeasure: () => view.requestMeasure(),
    destroy: () => view.destroy(),
  };

  return api;
}
