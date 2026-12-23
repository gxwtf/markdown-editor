/**
 * esbuild 打包：src/main.js -> assets/app.js + assets/app.css
 * 输出 IIFE，直接用 <script src> 引入，双击 index.html 也能跑（不需要服务器）。
 */
import * as esbuild from 'esbuild';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const root = path.resolve(import.meta.dirname, '..');
const watch = process.argv.includes('--watch');

/** 导出 HTML 时要把 KaTeX 样式内联进去，这里把 CSS 当字符串提供 */
const katexCssPlugin = {
  name: 'katex-css-text',
  setup(build) {
    build.onResolve({ filter: /^virtual:katex-css$/ }, () => ({ path: 'katex-css', namespace: 'katex' }));
    build.onLoad({ filter: /.*/, namespace: 'katex' }, async () => {
      const file = path.join(root, 'node_modules', 'katex', 'dist', 'katex.min.css');
      const css = await readFile(file, 'utf8');
      return { contents: `export default ${JSON.stringify(css)};`, loader: 'js' };
    });
  },
};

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
  plugins: [katexCssPlugin],
  logLevel: 'info',
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('[build] watching src/ …');
} else {
  await esbuild.build(options);
  await pruneLegacyFonts(path.join(root, 'assets'));
  await buildDist();
  console.log('[build] assets/app.js + assets/app.css 已生成，并输出部署目录 dist/');
}

/** 生成给 gxdeploy 静态部署使用的 dist/（index.html + icons/ + assets/）。 */
function buildDist() {
  const dist = path.join(root, 'dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  for (const item of ['index.html', 'icons', 'assets']) {
    cpSync(path.join(root, item), path.join(dist, item), { recursive: true });
  }
}

/**
 * KaTeX 会同时输出 woff2/woff/ttf 三份字体，体积约 1MB。
 * 现代浏览器只用 woff2（CSS 里排在第一个），其余删掉省空间。
 */
async function pruneLegacyFonts(dir) {
  const { readdir, rm } = await import('node:fs/promises');
  const files = await readdir(dir);
  let removed = 0;
  for (const file of files) {
    if (/\.(woff|ttf)$/i.test(file)) {
      await rm(path.join(dir, file));
      removed += 1;
    }
  }
  if (removed) console.log(`[build] 已移除 ${removed} 个旧格式字体，仅保留 woff2`);
}
