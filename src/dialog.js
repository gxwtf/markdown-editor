/** 轻量弹窗与轻提示（不依赖任何 UI 库） */
import { icon } from './icons.js';

let openCount = 0;

/**
 * 打开一个输入/确认弹窗
 * @param {object} options
 * @param {string} options.title 标题
 * @param {string} [options.desc] 说明
 * @param {Array<{name:string,label:string,placeholder?:string,value?:string}>} [options.fields]
 * @param {Array<{name:string,label:string,accept?:string}>} [options.files] 文件选择框
 * @param {string} [options.content] 额外的 HTML 内容（由调用方保证安全）
 * @param {string} [options.confirmText]
 * @param {string|null} [options.cancelText] 传 null 隐藏取消按钮
 * @returns {Promise<Record<string, any>|null>}
 */
export function openDialog(options) {
  const {
    title,
    desc = '',
    fields = [],
    files = [],
    content = '',
    confirmText = '确定',
    cancelText = '取消',
  } = options;

  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog" role="dialog" aria-modal="true">
        <h2 class="dialog__title"></h2>
        <p class="dialog__desc"></p>
        ${content ? '<div class="dialog__content"></div>' : ''}
        ${fields
          .map(
            (field, index) => `
          <label class="dialog__field">
            <span class="dialog__label"></span>
            <input class="dialog__input" type="text" data-field-index="${index}" />
          </label>`
          )
          .join('')}
        ${files
          .map(
            (file, index) => `
          <label class="dialog__field dialog__field--file">
            <span class="dialog__label"></span>
            <input class="dialog__file" type="file" data-file-index="${index}" />
          </label>`
          )
          .join('')}
        <div class="dialog__actions">
          ${
            cancelText === null
              ? ''
              : `<button class="btn" type="button" data-act="cancel"></button>`
          }
          <button class="btn btn--primary" type="button" data-act="ok"></button>
        </div>
      </div>`;

    const dialog = backdrop.querySelector('.dialog');
    dialog.querySelector('.dialog__title').textContent = title;
    const descEl = dialog.querySelector('.dialog__desc');
    descEl.textContent = desc;
    if (!desc) descEl.remove();
    if (content) dialog.querySelector('.dialog__content').innerHTML = content;

    const inputs = [...dialog.querySelectorAll('.dialog__input')];
    inputs.forEach((input, index) => {
      const field = fields[index];
      input.placeholder = field.placeholder || '';
      input.value = field.value || '';
      input.setAttribute('id', `dlg-${field.name}`);
      const label = dialog.querySelectorAll('.dialog__label')[index];
      label.textContent = field.label;
      label.setAttribute('for', `dlg-${field.name}`);
    });

    const fileInputs = [...dialog.querySelectorAll('.dialog__file')];
    fileInputs.forEach((input, index) => {
      const file = files[index];
      if (file.accept) input.accept = file.accept;
      const labels = dialog.querySelectorAll('.dialog__field--file .dialog__label');
      if (labels[index]) labels[index].textContent = file.label;
      input.setAttribute('id', `dlg-${file.name}`);
    });

    if (cancelText !== null) dialog.querySelector('[data-act="cancel"]').textContent = cancelText;
    dialog.querySelector('[data-act="ok"]').textContent = confirmText;

    let settled = false;
    const close = (result) => {
      if (settled) return;
      settled = true;
      openCount = Math.max(0, openCount - 1);
      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      resolve(result);
    };

    const submit = () => {
      const values = {};
      inputs.forEach((input, index) => {
        values[fields[index].name] = input.value.trim();
      });
      fileInputs.forEach((input, index) => {
        values[files[index].name] = input.files?.[0] || null;
      });
      close(values);
    };

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if (event.key === 'Enter') {
        const target = event.target;
        if (target instanceof HTMLInputElement || target === document.activeElement) {
          event.preventDefault();
          submit();
        }
      }
    };

    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close(null);
    });
    dialog.querySelector('[data-act="ok"]').addEventListener('click', submit);
    dialog.querySelector('[data-act="cancel"]')?.addEventListener('click', () => close(null));
    document.addEventListener('keydown', onKeyDown, true);

    document.body.appendChild(backdrop);
    openCount += 1;
    window.requestAnimationFrame(() => {
      if (inputs.length) {
        inputs[0].focus();
        inputs[0].select();
      } else {
        dialog.querySelector('[data-act="ok"]').focus();
      }
    });
  });
}

/** 底部轻提示 */
export function toast(message, { iconName = 'check', duration = 1700 } = {}) {
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${icon(iconName, 15)}<span></span>`;
  el.querySelector('span').textContent = message;
  stack.appendChild(el);

  setTimeout(() => {
    el.classList.add('toast--leaving');
    setTimeout(() => el.remove(), 220);
  }, duration);
}

export { icon };
