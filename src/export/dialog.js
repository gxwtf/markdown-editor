/** 导出选项弹窗 */
import { THEMES, THEME_ORDER } from './themes.js';
import { icon } from '../icons.js';

const FORMATS = [
  { id: 'md', label: 'Markdown', hint: '.md 源码' },
  { id: 'html', label: 'HTML', hint: '可独立打开的网页' },
  { id: 'pdf', label: 'PDF', hint: '打印为 PDF' },
];

export function openExportDialog({ hasAssets = false } = {}) {
  return new Promise((resolve) => {
    let format = 'md';
    let zip = false;
    let theme = 'preview';

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog export-dialog" role="dialog" aria-modal="true" aria-label="导出">
        <h2 class="dialog__title">导出</h2>
        <p class="dialog__desc">选择格式与样式；含本地图片时建议用 ZIP 打包。</p>

        <p class="dialog__section">格式</p>
        <div class="opt-list" data-group="format"></div>

        <div class="export-block" data-block="zip">
          <p class="dialog__section">打包方式</p>
          <div class="opt-list" data-group="zip"></div>
        </div>

        <div class="export-block" data-block="theme">
          <p class="dialog__section">样式</p>
          <div class="opt-list" data-group="theme"></div>
        </div>

        <p class="export-note"></p>

        <div class="dialog__actions">
          <button class="btn" type="button" data-act="cancel">取消</button>
          <button class="btn btn--primary" type="button" data-act="ok">导出</button>
        </div>
      </div>`;

    const dialog = backdrop.querySelector('.dialog');
    const note = dialog.querySelector('.export-note');

    const makeButton = (value, label, hint) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'opt-btn';
      button.dataset.value = value;
      button.innerHTML = `<span class="opt-btn__label">${label}</span>${
        hint ? `<span class="opt-btn__hint">${hint}</span>` : ''
      }`;
      return button;
    };

    // 格式
    const formatGroup = dialog.querySelector('[data-group="format"]');
    FORMATS.forEach((item) => {
      const button = makeButton(item.id, item.label, item.hint);
      button.addEventListener('click', () => {
        format = item.id;
        sync();
      });
      formatGroup.appendChild(button);
    });

    // 打包
    const zipGroup = dialog.querySelector('[data-group="zip"]');
    [
      { id: 'single', label: '单文件', hint: '图片内嵌' },
      { id: 'zip', label: 'ZIP 打包', hint: '图片放 images/' },
    ].forEach((item) => {
      const button = makeButton(item.id, item.label, item.hint);
      button.addEventListener('click', () => {
        zip = item.id === 'zip';
        sync();
      });
      zipGroup.appendChild(button);
    });

    // 样式
    const themeGroup = dialog.querySelector('[data-group="theme"]');
    THEME_ORDER.forEach((key) => {
      const button = makeButton(key, THEMES[key].label, '');
      button.addEventListener('click', () => {
        theme = key;
        sync();
      });
      themeGroup.appendChild(button);
    });

    const sync = () => {
      dialog.querySelectorAll('[data-group="format"] .opt-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.value === format));
      });
      dialog.querySelectorAll('[data-group="zip"] .opt-btn').forEach((b) => {
        const value = zip ? 'zip' : 'single';
        b.setAttribute('aria-pressed', String(b.dataset.value === value));
      });
      dialog.querySelectorAll('[data-group="theme"] .opt-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.value === theme));
      });

      const zipBlock = dialog.querySelector('[data-block="zip"]');
      const themeBlock = dialog.querySelector('[data-block="theme"]');
      zipBlock.hidden = format === 'pdf';
      themeBlock.hidden = format === 'md';

      note.textContent =
        format === 'pdf'
          ? '将打开打印面板，选择「另存为 PDF」即可。'
          : format === 'md'
            ? hasAssets
              ? '文档里有本地图片，建议选 ZIP，会把 images/ 一起打进去。'
              : '纯文本导出。'
            : format === 'html'
              ? zip
                ? 'ZIP 内是 index.html 与 images/，解压后可直接打开。'
                : '单文件 HTML，图片会内嵌为 data URL。'
              : '';
      note.hidden = !note.textContent;
    };

    let settled = false;
    const close = (value) => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      resolve(value);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(null);
      }
    };

    dialog.querySelector('[data-act="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-act="ok"]').addEventListener('click', () => {
      close({ format, zip, theme });
    });
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close(null);
    });
    document.addEventListener('keydown', onKeyDown, true);

    sync();
    document.body.appendChild(backdrop);
    window.requestAnimationFrame(() => dialog.querySelector('[data-act="ok"]').focus());
  });
}

export { icon };
