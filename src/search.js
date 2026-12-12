/** 查找：纯文本用 CodeMirror 原生搜索面板，所见即所得用一条浮动查找栏 */
import { openSearchPanel } from '@codemirror/search';
import { editorViewCtx } from '@milkdown/kit/core';
import { TextSelection } from '@milkdown/kit/prose/state';
import { icon } from './icons.js';

let bar = null;
let matches = [];
let cursor = -1;

function ensureBar(host) {
  if (bar) return bar;
  bar = document.createElement('div');
  bar.className = 'find-bar';
  bar.setAttribute('role', 'search');
  bar.innerHTML = `
    <input class="find-bar__input" type="text" placeholder="查找…" aria-label="查找" />
    <span class="find-bar__count">0 / 0</span>
    <button class="find-bar__btn" type="button" data-act="prev" title="上一个（Shift+Enter）" aria-label="上一个">${icon(
      'chevron-down',
      15
    )}</button>
    <button class="find-bar__btn" type="button" data-act="next" title="下一个（Enter）" aria-label="下一个">${icon(
      'chevron-down',
      15
    )}</button>
    <button class="find-bar__btn" type="button" data-act="close" title="关闭" aria-label="关闭">${icon('x', 15)}</button>
  `;
  const prevIcon = bar.querySelector('[data-act="prev"] svg');
  if (prevIcon) prevIcon.style.transform = 'rotate(180deg)';
  host.appendChild(bar);
  return bar;
}

function searchAll(state, query) {
  if (!query) return [];
  const lower = query.toLowerCase();
  const found = [];
  state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const text = node.text.toLowerCase();
    let idx = text.indexOf(lower);
    while (idx >= 0) {
      found.push({ from: pos + idx, to: pos + idx + query.length });
      idx = text.indexOf(lower, idx + Math.max(1, query.length));
    }
    return true;
  });
  return found;
}

function selectMatch(view, index, countEl) {
  const match = matches[index];
  if (!match) return;
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, match.from, match.to)).scrollIntoView()
  );
  view.focus();
  if (countEl) countEl.textContent = `${index + 1} / ${matches.length}`;
}

/**
 * 打开查找
 * @param {{ mode: 'text'|'wysiwyg', textEditor: any, getWysiwyg: () => any, host: HTMLElement }} options
 */
export function openFind({ mode, textEditor, getWysiwyg, host }) {
  if (mode === 'text') {
    if (textEditor) openSearchPanel(textEditor.view);
    return;
  }

  const wysiwyg = getWysiwyg?.();
  if (!wysiwyg) return;

  const view = wysiwyg.editor.ctx.get(editorViewCtx);
  const el = ensureBar(host);
  const input = el.querySelector('.find-bar__input');
  const countEl = el.querySelector('.find-bar__count');

  const step = (direction) => {
    matches = searchAll(view.state, input.value.trim());
    if (!matches.length) {
      cursor = -1;
      countEl.textContent = '0 / 0';
      return;
    }
    if (cursor < 0) {
      const sel = view.state.selection;
      let start = matches.findIndex((m) => m.from >= sel.from);
      if (start < 0) start = direction > 0 ? 0 : matches.length - 1;
      cursor = start;
    } else {
      cursor = (cursor + direction + matches.length) % matches.length;
    }
    selectMatch(view, cursor, countEl);
  };

  input.oninput = () => {
    matches = searchAll(view.state, input.value.trim());
    cursor = -1;
    countEl.textContent = `0 / ${matches.length}`;
  };
  input.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeFind();
    }
  };
  el.querySelector('[data-act="next"]').onclick = () => step(1);
  el.querySelector('[data-act="prev"]').onclick = () => step(-1);
  el.querySelector('[data-act="close"]').onclick = () => closeFind();

  el.classList.add('find-bar--open');
  matches = [];
  cursor = -1;
  countEl.textContent = '0 / 0';
  input.focus();
  input.select();
}

export function closeFind() {
  if (!bar) return;
  bar.classList.remove('find-bar--open');
  const input = bar.querySelector('.find-bar__input');
  if (document.activeElement === input) input.blur();
}
