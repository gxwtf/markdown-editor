/**
 * icons/*.svg 是图标的唯一来源。
 * 本脚本把它们打包成 src/icons.generated.js（内联 SVG 字符串），
 * 这样页面既不用额外请求图标文件，也能用 currentColor 跟随主题变色。
 */
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const iconDir = path.join(root, 'icons');
const outFile = path.join(root, 'src', 'icons.generated.js');

const files = (await readdir(iconDir)).filter((f) => f.endsWith('.svg')).sort();

const entries = [];
for (const file of files) {
  const name = file.replace(/\.svg$/, '');
  let svg = await readFile(path.join(iconDir, file), 'utf8');
  svg = svg
    .replace(/<!--[\s\S]*?-->/g, '') // 去掉版权注释
    .replace(/\sclass="[^"]*"/g, '')
    .replace(/\swidth="24"/g, '')
    .replace(/\sheight="24"/g, '')
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim();

  if (!/^<svg[\s>]/.test(svg)) throw new Error(`图标格式异常：${file}`);
  if (!/stroke="currentColor"|fill="currentColor"/.test(svg)) {
    console.warn(`[icons] ${file} 没有使用 currentColor，主题切换时可能不变色`);
  }
  entries.push(`  '${name}': ${JSON.stringify(svg)}`);
}

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(
  outFile,
  `// 由 scripts/build-icons.mjs 自动生成，请勿手动修改。\n// 图标来源：icons/*.svg\n\nexport const icons = {\n${entries.join(',\n')}\n};\n`,
  'utf8'
);

console.log(`[icons] ${files.length} 个图标 -> src/icons.generated.js`);
