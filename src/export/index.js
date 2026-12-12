/** 导出：文件下载、zip 打包、PDF 打印 */
import { zipSync, strToU8 } from 'fflate';
import { buildDocument, documentTitle, safeFileName } from './html.js';
import { collectAssets } from '../assets.js';

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** 把相对路径的图片换成 data URL（单文件导出用） */
async function inlineImages(html, assets) {
  let out = html;
  for (const { path, blob } of assets) {
    const dataUrl = await blobToDataUrl(blob);
    out = out.split(`src="${path}"`).join(`src="${dataUrl}"`);
  }
  return out;
}

async function makeZip(files) {
  const entries = {};
  for (const file of files) {
    if (typeof file.content === 'string') {
      entries[file.path] = strToU8(file.content);
    } else if (file.blob) {
      entries[file.path] = new Uint8Array(await file.blob.arrayBuffer());
    } else {
      entries[file.path] = new Uint8Array(file.content);
    }
  }
  return zipSync(entries, { level: 6 });
}

/** 导出 Markdown */
export async function exportMarkdown({ markdown, zip }) {
  const title = safeFileName(documentTitle(markdown));
  if (!zip) {
    download(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), `${title}.md`);
    return { filename: `${title}.md`, count: 1 };
  }
  const assets = collectAssets(markdown);
  const files = [{ path: `${title}.md`, content: markdown }, ...assets];
  download(new Blob([await makeZip(files)], { type: 'application/zip' }), `${title}.zip`);
  return { filename: `${title}.zip`, count: files.length };
}

/** 导出 HTML */
export async function exportHtml({ markdown, theme, zip }) {
  const title = safeFileName(documentTitle(markdown));
  const { html } = buildDocument({ markdown, title, themeKey: theme });
  const assets = collectAssets(markdown);

  if (!zip) {
    const single = assets.length ? await inlineImages(html, assets) : html;
    download(new Blob([single], { type: 'text/html;charset=utf-8' }), `${title}.html`);
    return { filename: `${title}.html`, count: 1 };
  }

  const files = [{ path: 'index.html', content: html }, ...assets];
  download(new Blob([await makeZip(files)], { type: 'application/zip' }), `${title}.zip`);
  return { filename: `${title}.zip`, count: files.length };
}

/**
 * 导出 PDF：打开打印面板，目的地默认就是「另存为 PDF」，也可以直接打印。
 * 页眉/页脚由 @page 规则控制（可选），浏览器自带的在面板「更多设置」里关闭。
 */
export async function exportPdf({ markdown, theme, header = false, footer = false }) {
  const title = safeFileName(documentTitle(markdown));
  const { html } = buildDocument({
    markdown,
    title,
    themeKey: theme,
    print: { header, footer },
  });
  const assets = collectAssets(markdown);
  const finalHtml = assets.length ? await inlineImages(html, assets) : html;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'print');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  doc.open();
  doc.write(finalHtml);
  doc.close();

  const win = iframe.contentWindow;
  const cleanup = () => setTimeout(() => iframe.remove(), 1500);
  const fire = () => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  };

  if (doc.fonts?.ready) {
    doc.fonts.ready.then(() => setTimeout(fire, 350));
  } else {
    setTimeout(fire, 700);
  }

  return { filename: `${title}.pdf`, count: 1 };
}
