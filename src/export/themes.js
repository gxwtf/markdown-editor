/**
 * 导出 HTML / PDF 时用的样式主题。
 * 四种：本站预览风格、所见即所得风格、GitHub、VS Code。
 */

const COMMON = `
  *, *::before, *::after { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body { margin: 0; }
  .markdown-body { max-width: %MAXW%; margin: 0 auto; padding: %PAD%;  }
  .markdown-body > :first-child { margin-top: 0; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3,
  .markdown-body h4, .markdown-body h5, .markdown-body h6 {
    margin: 1.5em 0 .6em; font-weight: %HEADW%; line-height: 1.3; color: %HEAD% ;
  }
  .markdown-body p { margin: 0 0 1em; }
  .markdown-body .md-center { display: block; text-align: center; }
  .markdown-body a { color: %LINK%; text-decoration: none; }
  .markdown-body a:hover { text-decoration: underline; }
  .markdown-body strong { font-weight: 650; color: %STRONG%; }
  .markdown-body ul, .markdown-body ol { margin: 0 0 1em; padding-left: 1.5em; }
  .markdown-body li { margin: .3em 0; }
  .markdown-body li::marker { color: %MARKER%; }
  .markdown-body img { max-width: 100%; border-radius: %IMGRAD%; }
  .markdown-body code {
    padding: .16em .38em; border-radius: 5px; font-size: .88em;
    font-family: %MONO%; background: %CODEBG%; color: %CODEFG%;
  }
  .markdown-body pre {
    margin: 1.1em 0; padding: 14px 16px; overflow: auto; border-radius: %PRERAD%;
    background: %PREBG%; border: 1px solid %PRELINE%;
  }
  .markdown-body pre code { padding: 0; background: none; color: %PRETEXT%; font-size: 13px; line-height: 1.65; }
  .markdown-body blockquote {
    margin: 1.2em 0; padding: .4em 0 .4em 1em; color: %QUOTEFG%;
    border-left: 3px solid %QUOTELINE%; background: %QUOTEBG%; border-radius: 0 8px 8px 0;
  }
  .markdown-body blockquote > :last-child { margin-bottom: 0; }
  .markdown-body hr { margin: 2em 0; border: 0; border-top: 1px solid %HR%; }
  .markdown-body table { border-collapse: collapse; margin: 1.1em 0; display: block; overflow: auto; font-size: .94em; }
  .markdown-body th, .markdown-body td { padding: 8px 13px; border: 1px solid %TBLINE%; text-align: left; }
  .markdown-body thead th { background: %THEADBG%; font-weight: 650; color: %THFG%; border-bottom-width: 2px; }
  .markdown-body input[type="checkbox"] { margin-right: .5em; vertical-align: 1px; accent-color: %LINK%; }
  .markdown-body ul.contains-task-list { padding-left: 1.1em; }
  .markdown-body li.task-list-item { list-style: none; }
  .markdown-body .footnotes {
    margin-top: 2.4em; padding-top: 1em; border-top: 1px solid %HR%;
    font-size: .9em; color: %QUOTEFG%;
  }
  .markdown-body .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .markdown-body .md-video-embed, .markdown-body video.md-video {
    display: block; width: 100%; max-width: 100%; aspect-ratio: 16/9;
    border: 0; border-radius: 10px; background: #000; margin: 1.1em 0;
  }
  .markdown-body .katex-display { overflow-x: auto; overflow-y: hidden; padding: .2em 0; }
  .markdown-body .heading-anchor { display: none; }
  .markdown-body .hljs-comment, .markdown-body .hljs-quote { color: %CMT%; font-style: italic; }
  .markdown-body .hljs-keyword, .markdown-body .hljs-selector-tag, .markdown-body .hljs-literal { color: %KW%; }
  .markdown-body .hljs-string, .markdown-body .hljs-regexp, .markdown-body .hljs-addition { color: %STR%; }
  .markdown-body .hljs-number, .markdown-body .hljs-symbol, .markdown-body .hljs-bullet { color: %NUM%; }
  .markdown-body .hljs-title, .markdown-body .hljs-section { color: %FN%; }
  .markdown-body .hljs-type, .markdown-body .hljs-built_in { color: %TY%; }
  .markdown-body .hljs-attr, .markdown-body .hljs-attribute, .markdown-body .hljs-variable { color: %ATTR%; }
`;

function build(palette) {
  let css = COMMON;
  Object.entries(palette).forEach(([key, value]) => {
    css = css.split(`%${key}%`).join(String(value));
  });
  return css;
}

/* ---------------- 1. 本站预览风格 ---------------- */
const preview = build({
  MAXW: '820px',
  PAD: '48px 40px 64px',
  HEADW: '650',
  HEAD: '#101319',
  LINK: '#a31f34',
  STRONG: '#101319',
  MARKER: '#a3243a',
  IMGRAD: '8px',
  MONO: '"SF Mono", ui-monospace, Menlo, Consolas, monospace',
  CODEBG: '#f2f3f6',
  CODEFG: '#8f1a2c',
  PREBG: '#f7f8fa',
  PRELINE: '#e9eaee',
  PRERAD: '10px',
  PRETEXT: '#1f2329',
  QUOTEFG: '#5c636e',
  QUOTELINE: '#e4c9cf',
  QUOTEBG: '#fafbfc',
  HR: '#e9eaee',
  TBLINE: '#9aa1ac',
  THEADBG: '#e9ebf0',
  THFG: '#101319',
  CMT: '#8b939f',
  KW: '#a3153a',
  STR: '#0b7a5b',
  NUM: '#b45309',
  FN: '#1d4ed8',
  TY: '#7c3aed',
  ATTR: '#0e7490',
});

const previewCss = `
  ${preview}
  body { background: #ffffff; color: #1f2329; font: 15px/1.78 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
  .markdown-body h1 { font-size: 1.82em; padding-bottom: .32em; border-bottom: 1px solid #e9eaee; letter-spacing: -.024em; }
  .markdown-body h2 { font-size: 1.42em; padding-bottom: .26em; border-bottom: 1px solid #e9eaee; }
  .markdown-body h3 { font-size: 1.19em; }
  .markdown-body h4 { font-size: 1.05em; }
  .markdown-body h5, .markdown-body h6 { font-size: .98em; color: #5c636e; }
  .markdown-body a { border-bottom: 1px solid #e4c9cf; }
  .markdown-body th, .markdown-body td { border-color: #9aa1ac; }
  .markdown-body tbody tr:nth-child(even) { background: #fafbfc; }
  .markdown-body .footnotes ol { padding-left: 1.2em; }
`;

/* ---------------- 2. 所见即所得风格 ---------------- */
const wysiwyg = build({
  MAXW: '760px',
  PAD: '56px 44px 80px',
  HEADW: '600',
  HEAD: '#1c1c1c',
  LINK: '#333333',
  STRONG: '#1c1c1c',
  MARKER: '#4d4d4d',
  IMGRAD: '10px',
  MONO: '"Space Mono", "SF Mono", Menlo, Consolas, monospace',
  CODEBG: '#f0f0f0',
  CODEFG: '#ba1a1a',
  PREBG: '#f7f7f7',
  PRELINE: '#ededed',
  PRERAD: '12px',
  PRETEXT: '#1c1c1c',
  QUOTEFG: '#4d4d4d',
  QUOTELINE: '#cfcfcf',
  QUOTEBG: 'transparent',
  HR: '#e0e0e0',
  TBLINE: '#dddddd',
  THEADBG: '#f2f2f2',
  THFG: '#1c1c1c',
  CMT: '#8a8a8a',
  KW: '#ba1a1a',
  STR: '#2f7d4f',
  NUM: '#a15c00',
  FN: '#1a4fba',
  TY: '#6b3fbf',
  ATTR: '#0f6f77',
});

const wysiwygCss = `
  ${wysiwyg}
  body { background: #ffffff; color: #1c1c1c; font: 16px/1.75 "Noto Sans", -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
  .markdown-body h1 { font-size: 2em; margin-top: 1.2em; }
  .markdown-body h2 { font-size: 1.55em; }
  .markdown-body h3 { font-size: 1.25em; }
  .markdown-body a { border-bottom: 1px solid #cfcfcf; }
  .markdown-body blockquote { padding-left: 1.1em; border-left: 3px solid #a8a8a8; }
  .markdown-body th, .markdown-body td { border-color: #dddddd; }
`;

/* ---------------- 3. GitHub ---------------- */
const github = build({
  MAXW: '980px',
  PAD: '45px 32px 60px',
  HEADW: '600',
  HEAD: '#1f2328',
  LINK: '#0969da',
  STRONG: '#1f2328',
  MARKER: '#59636e',
  IMGRAD: '0',
  MONO: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
  CODEBG: 'rgba(129,139,152,.12)',
  CODEFG: '#1f2328',
  PREBG: '#f6f8fa',
  PRELINE: '#d1d9e0',
  PRERAD: '6px',
  PRETEXT: '#1f2328',
  QUOTEFG: '#59636e',
  QUOTELINE: '#d1d9e0',
  QUOTEBG: 'transparent',
  HR: '#d1d9e0',
  TBLINE: '#d1d9e0',
  THEADBG: '#f6f8fa',
  THFG: '#1f2328',
  CMT: '#59636e',
  KW: '#cf222e',
  STR: '#0a3069',
  NUM: '#0550ae',
  FN: '#8250df',
  TY: '#0550ae',
  ATTR: '#0550ae',
});

const githubCss = `
  ${github}
  body { background: #ffffff; color: #1f2328; font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif; }
  .markdown-body h1 { font-size: 2em; padding-bottom: .3em; border-bottom: 1px solid #d1d9e0; }
  .markdown-body h2 { font-size: 1.5em; padding-bottom: .3em; border-bottom: 1px solid #d1d9e0; }
  .markdown-body h3 { font-size: 1.25em; }
  .markdown-body h4 { font-size: 1em; }
  .markdown-body h5 { font-size: .875em; }
  .markdown-body h6 { font-size: .85em; color: #59636e; }
  .markdown-body a:hover { text-decoration: underline; }
  .markdown-body table { display: table; width: max-content; max-width: 100%; }
  .markdown-body tr:nth-child(2n) { background: #f6f8fa; }
  .markdown-body li + li { margin-top: .25em; }
`;

/* ---------------- 4. VS Code ---------------- */
const vscode = build({
  MAXW: '900px',
  PAD: '40px 40px 60px',
  HEADW: '600',
  HEAD: '#d4d4d4',
  LINK: '#3794ff',
  STRONG: '#d4d4d4',
  MARKER: '#808080',
  IMGRAD: '0',
  MONO: 'Consolas, "Courier New", ui-monospace, Menlo, monospace',
  CODEBG: '#2a2a2a',
  CODEFG: '#ce9178',
  PREBG: '#252526',
  PRELINE: '#3c3c3c',
  PRERAD: '4px',
  PRETEXT: '#d4d4d4',
  QUOTEFG: '#9da5b4',
  QUOTELINE: '#616161',
  QUOTEBG: 'transparent',
  HR: '#3c3c3c',
  TBLINE: '#3c3c3c',
  THEADBG: '#2d2d2d',
  THFG: '#d4d4d4',
  CMT: '#6a9955',
  KW: '#569cd6',
  STR: '#ce9178',
  NUM: '#b5cea8',
  FN: '#dcdcaa',
  TY: '#4ec9b0',
  ATTR: '#9cdcfe',
});

const vscodeCss = `
  ${vscode}
  html, body { background: #1e1e1e; }
  body { color: #d4d4d4; font: 16px/1.6 "Segoe UI", -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .markdown-body h1 { font-size: 2em; padding-bottom: .3em; border-bottom: 1px solid #3c3c3c; }
  .markdown-body h2 { font-size: 1.5em; padding-bottom: .3em; border-bottom: 1px solid #3c3c3c; }
  .markdown-body h3 { font-size: 1.17em; }
  .markdown-body h4 { font-size: 1em; }
  .markdown-body h5 { font-size: .83em; }
  .markdown-body h6 { font-size: .67em; color: #9da5b4; }
  .markdown-body a:hover { text-decoration: underline; }
  .markdown-body tbody tr:nth-child(even) { background: #232323; }
  .markdown-body .footnotes { border-top-color: #3c3c3c; }
`;

export const THEMES = {
  preview: { label: '纯文本 + 预览风格', css: previewCss },
  wysiwyg: { label: '所见即所得风格', css: wysiwygCss },
  github: { label: 'GitHub 风格', css: githubCss },
  vscode: { label: 'VS Code 风格', css: vscodeCss },
};

export const THEME_ORDER = ['preview', 'wysiwyg', 'github', 'vscode'];
