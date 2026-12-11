/**
 * 代码块里可选的语言。
 *
 * Crepe 默认用 @codemirror/language-data，会把全部语言（含 legacy-modes）
 * 一起打进包里，约 900KB。这里只保留常用语言，显式声明更可控。
 */
import { LanguageDescription, StreamLanguage } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { cpp } from '@codemirror/lang-cpp';
import { csharp } from '@codemirror/legacy-modes/mode/clike';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { sql } from '@codemirror/lang-sql';
import { yaml } from '@codemirror/lang-yaml';
import { xml } from '@codemirror/lang-xml';
import { markdown } from '@codemirror/lang-markdown';

const lang = (name, alias, extensions, factory) =>
  LanguageDescription.of({
    name,
    alias,
    extensions,
    load: () => Promise.resolve(factory()),
  });

export const CODE_LANGUAGES = [
  lang('JavaScript', ['js', 'jsx', 'ts', 'tsx', 'typescript'], ['js', 'jsx', 'ts', 'tsx'], () =>
    javascript({ jsx: true, typescript: true })
  ),
  lang('Python', ['py'], ['py'], () => python()),
  lang('C', ['c'], ['c'], () => cpp()),
  lang('C++', ['cpp', 'cxx', 'cc', 'h', 'hpp'], ['cpp', 'cxx', 'cc', 'h', 'hpp'], () => cpp()),
  lang('C#', ['cs', 'csharp'], ['cs'], () => StreamLanguage.define(csharp)),
  lang('HTML', ['htm'], ['html', 'htm'], () => html()),
  lang('CSS', [], ['css'], () => css()),
  lang('JSON', [], ['json'], () => json()),
  lang('SQL', [], ['sql'], () => sql()),
  lang('YAML', ['yml'], ['yaml', 'yml'], () => yaml()),
  lang('XML', [], ['xml', 'svg'], () => xml()),
  lang('Markdown', ['md'], ['md', 'markdown'], () => markdown()),
];
