/**
 * Milkdown 侧的「视频节点」：
 * 让所见即所得模式也能把独占一行的视频链接渲染成播放器，并原样序列化回 Markdown。
 *
 * 说明：remark 插件必须用 $remark() 注册（Crepe 自己的 remark-math 也是这么做的），
 * 直接 ctx.update(remarkPluginsCtx) 会赶在解析器创建之后才执行，等于没生效。
 */
import { $node, $remark, $view } from '@milkdown/kit/utils';
import { remarkVideo } from '../markdown/video.js';

const videoRemark = $remark('mdVideoRemark', () => remarkVideo);

const videoNode = $node('md_video', () => ({
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  attrs: {
    src: { default: '' },
    kind: { default: 'iframe' },
    url: { default: '' },
  },
  parseDOM: [
    {
      tag: 'div[data-md-video]',
      getAttrs: (dom) => ({
        src: dom.getAttribute('data-src') || '',
        kind: dom.getAttribute('data-kind') || 'iframe',
        url: dom.getAttribute('data-url') || '',
      }),
    },
  ],
  toDOM: (node) => [
    'div',
    {
      'data-md-video': 'true',
      'data-src': node.attrs.src,
      'data-kind': node.attrs.kind,
      'data-url': node.attrs.url,
      class: 'md-video-node',
    },
  ],
  parseMarkdown: {
    match: ({ type }) => type === 'mdVideo',
    runner: (state, node, type) => {
      state.addNode(type, { src: node.src, kind: node.kind, url: node.url || '' });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'md_video',
    runner: (state, node) => {
      state.openNode('paragraph');
      state.addNode('text', undefined, node.attrs.url || node.attrs.src);
      state.closeNode();
    },
  },
}));

const videoView = $view(videoNode, () => (initialNode) => {
  const dom = document.createElement('div');
  dom.className = 'md-video-node';
  dom.dataset.mdVideo = 'true';
  dom.contentEditable = 'false';

  const render = (node) => {
    const { src, kind } = node.attrs;
    dom.dataset.src = src;
    dom.dataset.kind = kind;
    dom.replaceChildren();

    if (kind === 'video') {
      const video = document.createElement('video');
      video.src = src;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      dom.appendChild(video);
      return;
    }

    const frame = document.createElement('iframe');
    frame.src = src;
    frame.loading = 'lazy';
    frame.referrerPolicy = 'no-referrer';
    frame.allowFullscreen = true;
    frame.setAttribute('frameborder', '0');
    frame.setAttribute(
      'allow',
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
    );
    dom.appendChild(frame);
  };

  render(initialNode);

  return {
    dom,
    update: (updated) => {
      if (updated.type.name !== 'md_video') return false;
      if (updated.attrs.src === dom.dataset.src && updated.attrs.kind === dom.dataset.kind) return true;
      render(updated);
      return true;
    },
    ignoreMutation: () => true,
  };
});

/** 一起交给 crepe.editor.use()；videoRemark 是 $remark 返回的元组 */
export const videoPlugins = [videoRemark, videoNode, videoView];
