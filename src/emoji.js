/** emoji ↔ 短代码：所见即所得里 emoji 会被存成字符，导出/切回纯文本时还原成 :shortcode: */
import { emojiToName } from 'gemoji';

const EMOJI_RE = /\p{Extended_Pictographic}/u;

/**
 * 把 emoji 字符转成 :shortcode:，未知的保持原样
 * @param {string} text
 */
export function emojiToShortcodes(text) {
  if (!text || !EMOJI_RE.test(text)) return text;
  try {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    let out = '';
    for (const { segment } of segmenter.segment(text)) {
      const name = emojiToName[segment];
      out += name ? `:${name}:` : segment;
    }
    return out;
  } catch {
    return text;
  }
}
