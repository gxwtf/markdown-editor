/**
 * 本地图片资源：用相对路径引用（images/xxx.png），
 * 图片本身存到 IndexedDB，预览用 objectURL 还原，导出时打进 zip。
 */
const DB_NAME = 'gxwtf-md';
const DB_VERSION = 1;
const STORE = 'images';
const DIR = 'images';

let dbPromise = null;
const blobs = new Map(); // name -> Blob
const urls = new Map(); // name -> objectURL

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'name' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function tx(mode) {
  return openDB().then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

/** 启动时把已保存的图片读回内存，生成 objectURL */
export async function initAssets() {
  try {
    const store = await tx('readonly');
    const records = await new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    for (const record of records) {
      if (!record?.name || !record?.blob) continue;
      blobs.set(record.name, record.blob);
      urls.set(record.name, URL.createObjectURL(record.blob));
    }
  } catch {
    /* 隐私模式 / 不支持 IndexedDB 时静默降级为纯内存 */
  }
}

/** 把文件名清洗成安全的相对路径名 */
function safeName(fileName) {
  const base = String(fileName || 'image.png')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80);
  return base || 'image.png';
}

/** 避免重名 */
function uniqueName(fileName) {
  const base = safeName(fileName);
  if (!blobs.has(base)) return base;
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  let i = 2;
  while (blobs.has(`${stem}-${i}${ext}`)) i += 1;
  return `${stem}-${i}${ext}`;
}

/**
 * 添加一张本地图片
 * @param {File|Blob} file
 * @returns {Promise<{name: string, path: string, url: string}>}
 */
export async function addAsset(file) {
  const name = uniqueName(file.name || 'image.png');
  blobs.set(name, file);
  const url = URL.createObjectURL(file);
  urls.set(name, url);
  try {
    const store = await tx('readwrite');
    store.put({ name, blob: file, type: file.type || '', addedAt: Date.now() });
  } catch {
    /* 存不进 IndexedDB 就只在本次会话有效 */
  }
  return { name, path: `${DIR}/${name}`, url };
}

/** 相对路径 → 可直接显示的 URL */
export function resolveAsset(src) {
  if (!src) return null;
  if (/^(https?:|data:|blob:|\/\/)/i.test(src)) return null;
  const name = src.replace(/^\.?\/?(images\/)?/i, '').replace(/^\.\//, '');
  return urls.get(name) || urls.get(src) || null;
}

/** 文档里引用到的本地图片（用于导出 zip） */
export function collectAssets(markdown) {
  const found = new Map();
  const re = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = re.exec(markdown))) {
    const src = match[1];
    const url = resolveAsset(src);
    if (!url) continue;
    const name = src.replace(/^\.?\/?(images\/)?/i, '');
    const blob = blobs.get(name);
    if (blob) found.set(`${DIR}/${name}`, blob);
  }
  return [...found.entries()].map(([path, blob]) => ({ path, blob }));
}

export { DIR as ASSET_DIR };
