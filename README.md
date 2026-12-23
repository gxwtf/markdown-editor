# 广学五题坊 | Markdown 编辑器

静态 Markdown 编辑器：电脑端 **纯文本（语法高亮）+ 预览** 与 **所见即所得（Word 式排版）**。可保存到浏览器、导出 Markdown / HTML / PDF。

## 快速开始

```bash
pnpm install
pnpm build      # 生成 src/icons.generated.js + assets/app.js + assets/app.css，并复制到 dist/ 供 gxdeploy 部署
pnpm serve      # http://127.0.0.1:4173/
```

**构建产物 `assets/` 不进仓库**，clone 后必须先 `pnpm build` 才能打开页面（IIFE 打包，构建完直接双击 `index.html` 也能用）。改源码时 `pnpm dev` 会 watch 重打包。

部署由 `gxdeploy`（`project.sh deploy gxmarkdown`）完成：它会在隔离副本里执行 `pnpm build`，把 `dist/` 快照后同步到线上（构建是逐字节可复现的，同一份源码产出一致）：

```bash
rm -rf assets && pnpm install && pnpm build
```

## 功能

- 模式：CodeMirror 6 源码编辑 + remark 实时预览；Milkdown Crepe 所见即所得。
- 分屏：电脑端左右分屏（大屏竖屏时上下分屏），分隔条可拖动；窄屏改由模式切换切换源码 / 预览
- 手机 / 竖屏：模式切换改为文字按钮并拆出独立的「预览」、操作按钮缩小并自动换行，正文与输入区按 16px 适配，宽表格 / 代码块在内部横向滚动
- 保存：`localStorage` 自动保存 + `Ctrl+S`，刷新恢复（含编辑模式）
- 导出：Markdown / HTML / PDF，HTML & PDF 可选 4 套样式（本站预览 / 所见即所得 / GitHub / VS Code）
- 查找：纯文本用 CodeMirror 搜索面板，所见即所得用浮动查找栏
- 图片：图床链接 / 本地文件（相对路径 + ZIP 打包）/ Base64 内嵌
- 深浅色主题，配色与图标风格对齐 gxwtf.cn

## Markdown 语法

GFM（表格、删除线、任务列表、自动链接、脚注）、标题锚点、emoji 短代码 `:smile:`、LaTeX（`$…$` / `$$…$$`）、视频嵌入（独占一行的 YouTube / Bilibili 链接或 `.mp4` 直链）、标题 1–6。以上两种模式都支持。

代码块语言：JS/TS、Python、C、C++、C#、HTML、CSS、JSON、SQL、YAML、XML、Markdown（改 `src/editor/languages.js`）。

## 导出与保存

| 格式 | 单文件 | ZIP |
| --- | --- | --- |
| Markdown | `.md` | `.md` + `images/` |
| HTML | 图片内嵌 data URL | `index.html` + `images/` |
| PDF | 打印面板，目的地默认「另存为 PDF」，也可直接打印 | — |

PDF 的页眉（标题）/ 页脚（页码）可选，走 `@page` 规则；浏览器自带的页眉页脚在打印面板「更多设置」里关掉。

## 样式令牌

主色深红 `#a31f34`（暗色 `#d94255`），正文 `#1f2329`，次要 `#5c636e`，弱化 `#68707a`，分隔线 `#e9eaee`，行为线 `#9aa1ac`；面板圆角 14px，按钮 9px。全部在 `src/styles/tokens.css`。

## 目录

```
index.html              页面骨架
icons/*.svg             图标唯一来源（lucide），构建时内联
src/app.js              装配：模式、分屏、保存/导出/查找
src/markdown.js         remark 流水线（gfm / gemoji / math / 视频 / 锚点 / katex / sanitize）
src/editor/text.js      CodeMirror 6 编辑器与命令
src/editor/wysiwyg.js   Milkdown Crepe 编辑器与命令映射
src/editor/*-node.js    视频 / 行间公式的自定义节点
src/export/             主题、HTML 生成、zip、打印
src/styles/             令牌 / 外壳布局 / 正文排版
scripts/                图标生成、esbuild 打包、静态服务器
assets/                 构建产物（gitignore，由 pnpm build 生成）
```

## 踩过的坑（改代码前先看）

- **Crepe 命令按名字调用**：Crepe 内置 bundle 与 `@milkdown/preset-*` 的命令 key 不是同一实例，用 key 对象查会抛 `Context not found`，必须 `commands.call('ToggleStrong', payload)`。
- **追加 remark 插件用 `$remark()`**：直接 `ctx.update(remarkPluginsCtx)` 会晚于解析器创建，等于没生效。
- **KaTeX 的 span/div 要放开 `className` 与 `style`**：它靠 `mord`/`vlist`/`mfrac` 和内联定位排版，只放行 `katex*` 会让公式塌成平文本。
- **sanitize 要设 `clobberPrefix: ''`**：否则标题 id 被加前缀，锚点 href 对不上。
- **面板用 `overflow: clip`**：`hidden` 的容器仍会被锚点跳转程序滚动，点脚注会让整块面板滚走。
- **行间公式单独建了节点**：Crepe 会把 `$$…$$` 解析成 LaTeX 代码块，`math-node.js` 再转回数学块。

## 快捷键

`Ctrl+S` 保存 · `Ctrl+F` 查找 · `Ctrl+B/I` 加粗斜体 · `Ctrl+E` 行内代码 · `Ctrl+K` 链接 · `Ctrl+Alt+1~6` 标题 · `Ctrl+Z` 撤销

## 已知限制

- 保存依赖浏览器存储，换浏览器/清缓存会丢，长期保存请导出自存。
- 表格经所见即所得往返后会被 Crepe 重排成等宽对齐（Markdown 序列化常态）。
- 视频只在链接独占一行时嵌入；行内链接仍是普通链接。
- emoji 在所见即所得里显示为字符，切回源码/导出时自动还原成 `:shortcode:`。
