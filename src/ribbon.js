/** 第二行：Word 式功能区（图标全部来自 icons/） */
import { icon } from './icons.js';

const GROUPS = [
  {
    items: [
      { id: 'undo', name: 'undo', label: '撤销', shortcut: 'Ctrl+Z' },
      { id: 'redo', name: 'redo', label: '重做', shortcut: 'Ctrl+Shift+Z' },
      { id: 'save', name: 'save', label: '保存到浏览器', shortcut: 'Ctrl+S' },
      { id: 'export', name: 'download', label: '导出' },
    ],
  },
  {
    items: [{ id: 'search', name: 'search', label: '查找', shortcut: 'Ctrl+F' }],
  },
  { kind: 'heading' },
  {
    items: [
      { id: 'bold', name: 'bold', label: '加粗', shortcut: 'Ctrl+B', toggle: true },
      { id: 'italic', name: 'italic', label: '斜体', shortcut: 'Ctrl+I', toggle: true },
      { id: 'strike', name: 'strikethrough', label: '删除线', toggle: true },
      { id: 'inline-code', name: 'code', label: '行内代码', shortcut: 'Ctrl+E', toggle: true },
      { id: 'link', name: 'link', label: '链接', shortcut: 'Ctrl+K', toggle: true },
      { id: 'clear-format', name: 'remove-formatting', label: '清除格式' },
    ],
  },
  {
    items: [
      { id: 'bullet-list', name: 'list', label: '无序列表', toggle: true },
      { id: 'ordered-list', name: 'list-ordered', label: '有序列表', toggle: true },
      { id: 'task-list', name: 'list-checks', label: '任务列表', toggle: true },
      { id: 'quote', name: 'text-quote', label: '引用', toggle: true },
      { id: 'hr', name: 'minus', label: '分隔线' },
    ],
  },
  {
    items: [
      { id: 'table', name: 'table', label: '表格' },
      { id: 'image', name: 'image', label: '图片' },
      { id: 'code-block', name: 'square-code', label: '代码块' },
    ],
  },
];

const HEADING_OPTIONS = [
  ['paragraph', '正文'],
  ['h1', '标题 1'],
  ['h2', '标题 2'],
  ['h3', '标题 3'],
  ['h4', '标题 4'],
  ['h5', '标题 5'],
  ['h6', '标题 6'],
];

function buttonHtml(item) {
  const title = item.shortcut ? `${item.label}（${item.shortcut}）` : item.label;
  return `<button class="ribbon-btn" type="button" data-command="${item.id}"${
    item.toggle ? ' aria-pressed="false"' : ''
  } title="${title}" aria-label="${title}">${icon(item.name, 18)}</button>`;
}

function headingHtml() {
  return `<div class="rgroup">
      <span class="select-wrap">
        <select class="heading-select" aria-label="段落样式">
          ${HEADING_OPTIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
        </select>
        <span class="select-wrap__chev" aria-hidden="true">${icon('chevron-down', 14)}</span>
      </span>
    </div>`;
}

/**
 * @param {HTMLElement} host
 * @param {(command: string) => void} onCommand
 */
export function buildRibbon(host, onCommand) {
  const html = GROUPS.map((group) => {
    if (group.kind === 'heading') return headingHtml();
    return `<div class="rgroup">${group.items.map(buttonHtml).join('')}</div>`;
  }).join('');

  host.innerHTML = html;

  // 点击按钮时不要抢走编辑器的焦点，否则选区会丢失（ProseMirror 尤其明显）
  host.addEventListener('mousedown', (event) => {
    if (event.target.closest('button[data-command]')) event.preventDefault();
  });

  host.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-command]');
    if (!button) return;
    onCommand(button.dataset.command);
  });

  const headingSelect = host.querySelector('.heading-select');
  headingSelect.addEventListener('change', () => {
    onCommand(headingSelect.value);
  });

  const buttons = [...host.querySelectorAll('button[data-command]')];

  return {
    /** 根据当前光标处的格式，更新按钮的按下状态 */
    syncFormat(format) {
      if (!format) return;
      const map = {
        bold: format.bold,
        italic: format.italic,
        strike: format.strike,
        'inline-code': format.code,
        link: format.link,
        'bullet-list': format.ul,
        'ordered-list': format.ol,
        'task-list': format.task,
        quote: format.quote,
      };
      buttons.forEach((button) => {
        if (!button.hasAttribute('aria-pressed')) return;
        const pressed = Boolean(map[button.dataset.command]);
        button.setAttribute('aria-pressed', String(pressed));
      });

      const value = format.heading ? `h${format.heading}` : 'paragraph';
      if (headingSelect.value !== value && [...headingSelect.options].some((o) => o.value === value)) {
        headingSelect.value = value;
      }
    },
  };
}
