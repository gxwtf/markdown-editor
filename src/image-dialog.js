/** 插入图片弹窗：图床链接 / 本地文件（相对路径）/ Base64 内嵌 */
import { icon } from './icons.js';

const MODES = [
  { id: 'url', label: '链接', hint: '图床地址' },
  { id: 'file', label: '本地文件', hint: '相对路径 · 导出打 ZIP' },
  { id: 'base64', label: 'Base64 内嵌', hint: '会增大体积' },
];

const formatSize = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/**
 * @returns {Promise<{mode: 'url'|'file'|'base64', href?: string, file?: File} | null>}
 */
export function openImageDialog() {
  return new Promise((resolve) => {
    let mode = 'url';

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    backdrop.innerHTML = `
      <div class="dialog" role="dialog" aria-modal="true" aria-label="插入图片">
        <h2 class="dialog__title">插入图片</h2>

        <p class="dialog__section">来源</p>
        <div class="opt-list" data-group="mode"></div>

        <div data-panel="url">
          <label class="dialog__field">
            <span class="dialog__label">图片地址</span>
            <input class="dialog__input" type="text" placeholder="https://…/cover.png" />
          </label>
          <div class="dialog__hint">
            <p>如果想要使用链接，请先将图片上传到任意图床。</p>
          </div>
        </div>

        <div data-panel="file" hidden>
          <label class="dialog__field dialog__field--file">
            <span class="dialog__label">选择本地图片</span>
            <input class="dialog__file" type="file" accept="image/*" data-kind="file" />
          </label>
          <div class="dialog__hint">
            <p>以相对路径 <code>images/xxx.png</code> 写入，图片存在浏览器本地。</p>
            <p>导出 Markdown / HTML 时选择 ZIP 会把图片一起打包。</p>
          </div>
        </div>

        <div data-panel="base64" hidden>
          <label class="dialog__field dialog__field--file">
            <span class="dialog__label">选择本地图片</span>
            <input class="dialog__file" type="file" accept="image/*" data-kind="base64" />
          </label>
          <div class="dialog__hint">
            <p>图片会以 base64 直接写进 Markdown，单文件即可分享。</p>
            <p>这样可能会明显增加文件大小（约为原图的 1.37 倍）。</p>
          </div>
        </div>

        <p class="dialog__info" hidden></p>

        <div class="dialog__actions">
          <button class="btn" type="button" data-act="cancel">取消</button>
          <button class="btn btn--primary" type="button" data-act="ok">插入图片</button>
        </div>
      </div>`;

    const dialog = backdrop.querySelector('.dialog');
    const info = dialog.querySelector('.dialog__info');
    const urlInput = dialog.querySelector('[data-panel="url"] .dialog__input');
    const fileInputs = {
      file: dialog.querySelector('[data-kind="file"]'),
      base64: dialog.querySelector('[data-kind="base64"]'),
    };

    // 方式选择
    const group = dialog.querySelector('[data-group="mode"]');
    MODES.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'opt-btn';
      button.dataset.value = item.id;
      button.innerHTML = `<span class="opt-btn__label">${item.label}</span><span class="opt-btn__hint">${item.hint}</span>`;
      button.addEventListener('click', () => {
        mode = item.id;
        sync();
      });
      group.appendChild(button);
    });

    const sync = () => {
      group.querySelectorAll('.opt-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.value === mode));
      });
      dialog.querySelectorAll('[data-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.panel !== mode;
      });
      updateInfo();
    };

    const updateInfo = () => {
      const file = fileInputs[mode]?.files?.[0];
      if (!file) {
        info.hidden = true;
        info.textContent = '';
        return;
      }
      info.hidden = false;
      if (mode === 'base64') {
        const approx = Math.round(file.size * 1.37);
        info.textContent = `已选择 ${file.name}（${formatSize(file.size)}），内嵌后约 ${formatSize(approx)}`;
      } else {
        info.textContent = `已选择 ${file.name}（${formatSize(file.size)}）`;
      }
    };

    Object.values(fileInputs).forEach((input) => {
      input.addEventListener('change', updateInfo);
    });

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
      } else if (event.key === 'Enter' && mode === 'url') {
        event.preventDefault();
        dialog.querySelector('[data-act="ok"]').click();
      }
    };

    dialog.querySelector('[data-act="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-act="ok"]').addEventListener('click', () => {
      if (mode === 'url') {
        close({ mode, href: urlInput.value.trim() });
      } else {
        const file = fileInputs[mode]?.files?.[0] || null;
        close({ mode, file });
      }
    });
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close(null);
    });
    document.addEventListener('keydown', onKeyDown, true);

    sync();
    document.body.appendChild(backdrop);
    window.requestAnimationFrame(() => urlInput.focus());
  });
}

export { icon };
