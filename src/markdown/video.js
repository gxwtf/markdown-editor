/**
 * 视频链接 → 内嵌播放器。
 * 规则：独占一行的视频链接会被替换成 mdVideo 节点。
 * 支持 YouTube / Bilibili / 直链视频文件（mp4/webm/ogg/mov）。
 *
 * 这个 remark 插件同时给“预览（remark）”和“所见即所得（Milkdown）”用，
 * 两边对 mdVideo 节点的处理分别见 markdown.js 与 editor/video-node.js。
 */

const PROVIDERS = [
  {
    name: 'youtube',
    test: /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i,
    src: (m) => `https://www.youtube.com/embed/${m[1]}`,
  },
  {
    name: 'bilibili',
    test: /^https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(BV[\w]+)/i,
    src: (m) => `https://player.bilibili.com/player.html?bvid=${m[1]}&high_quality=1&autoplay=0`,
  },
  {
    // 已经是播放器地址（往返一次后会出现）
    name: 'bilibili',
    test: /^https?:\/\/player\.bilibili\.com\/player\.html\?(?:.*&)?bvid=(BV[\w]+)/i,
    src: (m) => `https://player.bilibili.com/player.html?bvid=${m[1]}&high_quality=1&autoplay=0`,
  },
  {
    name: 'youtube',
    test: /^https?:\/\/(?:www\.)?youtube\.com\/embed\/([\w-]{11})/i,
    src: (m) => `https://www.youtube.com/embed/${m[1]}`,
  },
];

const VIDEO_FILE = /^https?:\/\/[^\s]+\.(mp4|webm|ogg|mov)(\?.*)?$/i;

/**
 * @param {string} url
 * @returns {{kind: 'iframe'|'video', src: string, provider: string} | null}
 */
export function toEmbed(url) {
  const value = String(url || '').trim();
  if (!value) return null;

  for (const provider of PROVIDERS) {
    const matched = value.match(provider.test);
    if (matched) return { kind: 'iframe', src: provider.src(matched), provider: provider.name };
  }
  if (VIDEO_FILE.test(value)) return { kind: 'video', src: value, provider: 'file' };
  return null;
}

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  fn(node);
  if (Array.isArray(node.children)) node.children.forEach((child) => walk(child, fn));
}

/** mdast：把「整段只有一个视频链接」的段落换成 mdVideo 节点 */
export function remarkVideo() {
  return (tree) => {
    walk(tree, (node) => {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        if (child.type !== 'paragraph' || child.children?.length !== 1) return child;
        const only = child.children[0];
        const url = only.type === 'link' ? only.url : only.type === 'text' ? only.value.trim() : null;
        if (!url) return child;
        const embed = toEmbed(url);
        if (!embed) return child;
        return { type: 'mdVideo', src: embed.src, kind: embed.kind, provider: embed.provider, url };
      });
    });
  };
}

/** 给 remark-rehype 用：mdVideo → <iframe> / <video> */
export function mdVideoHandler(state, node) {
  if (node.kind === 'video') {
    return {
      type: 'element',
      tagName: 'video',
      properties: { src: node.src, controls: true, playsInline: true, preload: 'metadata', className: ['md-video'] },
      children: [],
    };
  }
  return {
    type: 'element',
    tagName: 'iframe',
    properties: {
      src: node.src,
      className: ['md-video-embed'],
      allowFullScreen: true,
      frameBorder: '0',
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      loading: 'lazy',
      referrerPolicy: 'no-referrer',
      title: node.provider === 'bilibili' ? 'Bilibili 视频' : 'YouTube 视频',
    },
    children: [],
  };
}
