/**
 * 所见即所得编辑器：Milkdown Crepe
 * 提供与纯文本模式一致的 exec/getFormat 接口，方便功能区复用同一套命令。
 *
 * 注意：Crepe 自带的 bundle 与 @milkdown/preset-* 独立包里的命令 key 是不同实例，
 * 用 key 对象去 ctx.get() 会抛 “Context not found”，所以这里按命令名调用。
 */
import { Crepe } from '@milkdown/crepe';
import { editorViewCtx } from '@milkdown/kit/core';
import { $remark, insert as insertMarkdown } from '@milkdown/kit/utils';
import { undo as pmUndo, redo as pmRedo } from '@milkdown/kit/prose/history';
import remarkGemoji from 'remark-gemoji';
import { remarkGFMPlugin } from '@milkdown/kit/preset/gfm';
import { CODE_LANGUAGES } from './languages.js';
import { videoPlugins } from './video-node.js';
import { mathPlugins } from './math-node.js';
import { subSupPlugins } from './subsup-node.js';
import { emojiToShortcodes } from '../emoji.js';
import { resolveAsset } from '../assets.js';

const gemojiRemark = $remark('gemojiRemark', () => remarkGemoji);

function readFormat(state) {
  const { $from, empty, from, to } = state.selection;
  const marks = state.storedMarks || $from.marks() || [];
  const hasMark = (name) => marks.some((mark) => mark.type.name === name);

  let heading = 0;
  let quote = false;
  let ul = false;
  let ol = false;
  let task = false;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    const name = node.type.name;
    if (name === 'heading') heading = node.attrs.level || 0;
    if (name === 'blockquote') quote = true;
    if (name === 'bullet_list') ul = true;
    if (name === 'ordered_list') ol = true;
    if (name === 'list_item' && node.attrs.checked !== null && node.attrs.checked !== undefined) task = true;
  }

  const linkMark = state.schema.marks.link;
  const linkSelected = !empty && linkMark ? state.doc.rangeHasMark(from, to, linkMark) : false;

  return {
    bold: hasMark('strong'),
    italic: hasMark('emphasis'),
    strike: hasMark('strike_through') || hasMark('strikethrough'),
    code: hasMark('inlineCode') || hasMark('inline_code'),
    heading,
    quote,
    ul,
    ol,
    task,
    link: hasMark('link') || linkSelected,
  };
}

/** 把 Markdown 命令名映射到 Crepe 运行时注册的命令 */
const COMMAND_NAMES = {
  bold: 'ToggleStrong',
  italic: 'ToggleEmphasis',
  strike: 'ToggleStrikeThrough',
  'inline-code': 'ToggleInlineCode',
  link: 'ToggleLink',
  image: 'InsertImage',
  'bullet-list': 'ToggleBulletList',
  'ordered-list': 'ToggleOrderedList',
  task: 'ToggleTaskChecked',
  quote: 'ToggleBlockquote',
  h1: 'WrapInHeading',
  h2: 'WrapInHeading',
  h3: 'WrapInHeading',
  h4: 'WrapInHeading',
  h5: 'WrapInHeading',
  h6: 'WrapInHeading',
  paragraph: 'TurnIntoText',
  hr: 'InsertHr',
  table: 'InsertTable',
  'code-block': 'CreateCodeBlock',
};

export async function createWysiwyg({ host, value = '', onChange, onFormat }) {
  const crepe = new Crepe({
    root: host,
    defaultValue: value,
    featureConfigs: {
      [Crepe.Feature.CodeMirror]: { languages: CODE_LANGUAGES },
      [Crepe.Feature.Placeholder]: { text: '开始输入，或选中文字后用功能区排版……' },
      // 相对路径图片（images/xxx.png）在编辑器里用 objectURL 显示
      [Crepe.Feature.ImageBlock]: { proxyDomURL: (url) => resolveAsset(url) || url },
    },
  });

  // 关闭 GFM 单波浪号删除线（否则 H~2~O 会被解析成删除线并序列化为 H~~2~~O）
  crepe.editor.config((ctx) => {
    ctx.set(remarkGFMPlugin.options.key, { singleTilde: false });
  });

  // 追加 remark 插件：emoji 短代码、视频链接、行间公式、上下标兼容语法
  crepe.editor.use(gemojiRemark);
  [...videoPlugins, ...mathPlugins, ...subSupPlugins].forEach((plugin) => crepe.editor.use(plugin));

  await crepe.create();

  const editor = crepe.editor;
  const getView = () => editor.ctx.get(editorViewCtx);

  const invoke = (name, payload) =>
    editor.action((ctx) => {
      const commands = ctx.get('commands');
      return commands.call(name, payload);
    });

  // 内容变化 → 同步给外层（状态栏、模式切换）
  crepe.on((listener) => {
    listener.markdownUpdated((_ctx, markdown) => {
      onChange?.(markdown);
      scheduleFormat();
    });
  });

  // 选区变化 → 更新功能区按钮的按下状态
  let rafId = 0;
  function scheduleFormat() {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      try {
        onFormat?.(readFormat(getView().state));
      } catch {
        /* 编辑器尚未就绪 */
      }
    });
  }

  const view = getView();
  ['input', 'keyup', 'mouseup', 'focus', 'click'].forEach((type) => {
    view.dom.addEventListener(type, scheduleFormat);
  });
  document.addEventListener('selectionchange', () => {
    try {
      if (getView().hasFocus()) scheduleFormat();
    } catch {
      /* ignore */
    }
  });

  function exec(command, payload = {}) {
    switch (command) {
      case 'undo':
      case 'redo': {
        editor.action((ctx) => {
          const v = ctx.get(editorViewCtx);
          (command === 'undo' ? pmUndo : pmRedo)(v.state, v.dispatch, v);
        });
        break;
      }
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        invoke(COMMAND_NAMES[command], Number(command[1]));
        break;
      case 'paragraph':
        invoke(COMMAND_NAMES.paragraph);
        break;
      case 'table':
        invoke(COMMAND_NAMES.table, { row: 3, col: 3 });
        break;
      case 'link':
        invoke(COMMAND_NAMES.link, { href: payload.href || 'https://gxwtf.cn' });
        break;
      case 'image':
        invoke(COMMAND_NAMES.image, { src: payload.href || '', alt: payload.alt || '' });
        break;
      case 'task-list':
        invoke(COMMAND_NAMES['bullet-list']);
        invoke(COMMAND_NAMES.task);
        break;
      case 'clear-format': {
        editor.action((ctx) => {
          const v = ctx.get(editorViewCtx);
          const { state } = v;
          const { from, to, empty, $from } = state.selection;
          let tr = state.tr;
          if (!empty) {
            for (const mark of Object.values(state.schema.marks)) {
              tr = tr.removeMark(from, to, mark);
            }
          }
          if ($from.parent.type.name === 'heading') {
            const paragraph = state.schema.nodes.paragraph;
            if (paragraph) {
              tr = tr.setBlockType($from.before($from.depth), $from.after($from.depth), paragraph);
            }
          }
          if (tr.docChanged) v.dispatch(tr.scrollIntoView());
        });
        break;
      }
      default: {
        const name = COMMAND_NAMES[command];
        if (!name) return false;
        invoke(name);
      }
    }
    scheduleFormat();
    return true;
  }

  return {
    editor,
    // Milkdown 序列化会把独立成行的 URL 里的 . 和 : 转义（https\://…），这里还原成可读形式；
    // emoji 也还原成 :shortcode:，保证源码里是 emoji 语法
    getMarkdown: () =>
      emojiToShortcodes(
        crepe
          .getMarkdown()
          .replace(/^(https?\\?:\\?\/\\?\/\S+)$/gm, (line) => line.replace(/\\([.:/?#&=])/g, '$1'))
      ),
    setMarkdown(markdown) {
      crepe.setMarkdown(markdown);
      scheduleFormat();
    },
    /** 给 AI 帮写用的上下文：ProseMirror 选区文本 + 光标前后纯文本（限长） */
    getAIInput() {
      const state = getView().state;
      const { from, to, empty } = state.selection;
      const selection = empty ? '' : state.doc.textBetween(from, to, '\n');
      const before = state.doc.textBetween(0, from, '\n');
      const after = state.doc.textBetween(to, state.doc.content.size, '\n');
      return {
        selection: selection.slice(0, 4000),
        before: before.slice(-6000),
        after: after.slice(0, 6000),
      };
    },
    /** 用 Milkdown 的 Markdown 解析器把 AI 内容转成节点并替换当前选区/插入光标处 */
    insertAI(text) {
      editor.action(insertMarkdown(text, false));
      scheduleFormat();
      getView().focus();
    },
    exec,
    getFormat: () => readFormat(getView().state),
    focus: () => getView().focus(),
    destroy: () => crepe.destroy(),
  };
}
