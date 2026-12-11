/**
 * 用 esbuild alias 顶替 @codemirror/language-data。
 * Crepe 的代码块组件默认引入全量语言包（含 legacy-modes，约 900KB），
 * 这里换成按需的常用语言列表，见 src/editor/languages.js。
 */
export { CODE_LANGUAGES as languages } from '../editor/languages.js';
