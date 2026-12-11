/**
 * Milkdown 侧的「行间公式」节点。
 *
 * Crepe 自带的做法是把 $$...$$ 解析成 language=LaTeX 的代码块，
 * 所见即所得里就显示成一个代码块（用户看起来像“公式被当成代码”）。
 * 这里换成真正的数学块节点：用 KaTeX 渲染，序列化回 $$...$$。
 */
import katex from 'katex';
import { $node, $remark, $view } from '@milkdown/kit/utils';

const renderMath = (el, value) => {
  el.replaceChildren();
  try {
    katex.render(String(value || ''), el, {
      displayMode: true,
      throwOnError: false,
      strict: false,
    });
  } catch {
    el.textContent = value || '';
  }
};

/** Crepe 把 math 节点转成了 code(lang=LaTeX)，这里再转回数学块 */
export function remarkMathBlock() {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.children)) {
      node.children = node.children.map((child) => {
        walk(child);
        if (child.type === 'code' && String(child.lang || '').toLowerCase() === 'latex') {
          return { type: 'mdMath', value: child.value, position: child.position };
        }
        return child;
      });
    }
  };
  return (tree) => walk(tree);
}

const mathRemark = $remark('mdMathRemark', () => remarkMathBlock);

const mathNode = $node('md_math', () => ({
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  attrs: {
    value: { default: '' },
  },
  parseDOM: [
    {
      tag: 'div[data-md-math]',
      getAttrs: (dom) => ({ value: dom.getAttribute('data-value') || '' }),
    },
  ],
  toDOM: (node) => ['div', { 'data-md-math': 'true', class: 'md-math-node' }],
  parseMarkdown: {
    match: ({ type }) => type === 'mdMath',
    runner: (state, node, type) => {
      state.addNode(type, { value: node.value || '' });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'md_math',
    runner: (state, node) => {
      state.addNode('math', undefined, node.attrs.value);
    },
  },
}));

const mathView = $view(mathNode, () => (initialNode, view, getPos) => {
  const dom = document.createElement('div');
  dom.className = 'md-math-node';
  dom.dataset.mdMath = 'true';
  dom.contentEditable = 'false';
  dom.title = '双击编辑公式';

  const render = (node) => {
    dom.dataset.value = node.attrs.value;
    renderMath(dom, node.attrs.value);
  };

  render(initialNode);

  dom.addEventListener('dblclick', (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.dispatchEvent(
      new CustomEvent('md:edit-math', {
        detail: {
          value: initialNode.attrs.value,
          done: (next) => {
            if (typeof next !== 'string') return;
            const pos = typeof getPos === 'function' ? getPos() : null;
            if (pos == null) return;
            view.dispatch(view.state.tr.setNodeMarkup(pos, null, { value: next }));
            view.focus();
          },
        },
      })
    );
  });

  return {
    dom,
    update: (updated) => {
      if (updated.type.name !== 'md_math') return false;
      if (updated.attrs.value === dom.dataset.value) return true;
      render(updated);
      return true;
    },
    ignoreMutation: () => true,
  };
});

export const mathPlugins = [mathRemark, mathNode, mathView];
