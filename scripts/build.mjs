/**
 * esbuild 打包：src/main.js -> assets/app.js + assets/app.css
 * 输出 IIFE，直接用 <script src> 引入，双击 index.html 也能跑（不需要服务器）。
 */
import * as esbuild from 'esbuild';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const watch = process.argv.includes('--watch');

const options = {
  entryPoints: [path.join(root, 'src', 'main.js')],
  outdir: path.join(root, 'assets'),
  entryNames: 'app',
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'edge110', 'firefox110', 'safari16'],
  platform: 'browser',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  legalComments: 'none',
  loader: { '.svg': 'text', '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
  // Crepe 的代码块默认打进全部 CodeMirror 语言包，换成按需列表
  alias: {
    '@codemirror/language-data': path.join(root, 'src', 'shims', 'language-data.js'),
  },
  logLevel: 'info',
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('[build] watching src/ …');
} else {
  await esbuild.build(options);
  console.log('[build] assets/app.js + assets/app.css 已生成');
}
