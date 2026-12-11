# 广学五题坊 · Markdown 编辑器

为 gxwtf.cn 做的 Markdown 编辑器静态页面：**纯文本（语法高亮）+ 预览** 与 **所见即所得（像 Word 一样排版）** 两种模式，顶部一行品牌栏，第二行是 Word 式功能区，最右侧切换模式。

- 纯文本模式：CodeMirror 6 编辑 Markdown，右侧用 **remark** 渲染实时预览
- 所见即所得模式：Milkdown Crepe（ProseMirror）直接排版
- 横屏左右分屏、竖屏上下分屏，中间分隔条可拖动
- 图标全部来自 `icons/*.svg`，深浅色跟随 gxwtf.cn 的设计语言

## 快速开始

```bash
npm install
npm run build        # 生成 icons.generated.js + assets/app.js + assets/app.css
```

打包后直接双击 `index.html` 即可使用（IIFE 打包，不依赖服务器）。
需要本地服务时：

```bash
npm run serve        # http://127.0.0.1:4173/
```

开发时用 `npm run dev`（esbuild watch）。

## 目录结构

```
index.html                  页面骨架（顶栏 / 功能区容器 / 双栏 / 状态栏）
icons/*.svg                 全部 SVG 图标（唯一来源，来自 lucide）
scripts/build-icons.mjs     icons/*.svg → src/icons.generated.js（内联字符串）
scripts/build.mjs           esbuild 打包：src/main.js → assets/app.js + assets/app.css
scripts/serve.mjs           零依赖静态服务器
src/main.js                 入口（样式导入顺序：Crepe 主题 → 本站样式）
src/app.js                  装配：模式切换、分屏、状态栏、弹窗
src/ribbon.js               功能区按钮定义与按下状态同步
src/markdown.js             remark 流水线（parse → gfm → rehype → highlight → sanitize）
src/editor/text.js          CodeMirror 6 编辑器与 Markdown 命令
src/editor/wysiwyg.js       Milkdown Crepe 编辑器与命令映射
src/editor/languages.js     代码块可选语言（限制打包体积）
src/dialog.js               输入弹窗 / 快捷键面板 / 轻提示
src/theme.js                深浅色（跟随系统 + 手动切换）
src/sample.js               首屏示例文档
src/styles/tokens.css       设计令牌（颜色、圆角、字体、语法色）
src/styles/app.css          外壳布局与响应式
src/styles/content.css      正文排版、CodeMirror 主题、Crepe 变量覆写
assets/                     构建产物（app.js / app.css / KaTeX 字体）
_temp/                      临时文件（截图、npm 缓存、QA 脚本，已 gitignore）
```

## 样式来源

配色与排版取自 gxwtf.cn 的实际计算样式：

| 用途 | 取值 |
| --- | --- |
| 品牌强调色 | `#a31f34`（站点 `.cs-primary`），亮色渐变 `#ff5c7a → #ff2d55` |
| 正文 / 次要 / 弱化文字 | `#1f2329` / `#5c636e` / `#8f959e` |
| 分隔线 | `#e9eaee`、`#dee0e5` |
| 字体栈 | `-apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", …` |
| 圆角 | 面板 14px、按钮 9px、胶囊 999px |
| 深色 | 面板 `#171a1f`、底色 `#0f1115`、文字 `#e8eaed` |

图标使用 lucide（站点本身也用 lucide），统一放在 `icons/`，构建时内联成字符串，因此能跟随 `currentColor` 变色，也没有额外请求。

## 一点评估：为什么用 Milkdown Crepe

需求是「像 Word 那样的界面」，也就是 WYSIWYG。可选方案：

| 方案 | 工作量 | 结果 |
| --- | --- | --- |
| 自己用 ProseMirror 搭 schema + 工具栏 | 大（表格、列表、粘贴、撤销都要自己接） | 最可控，但一两千行起步 |
| **Milkdown Crepe** | 小（开箱：块级手柄、气泡工具条、表格、代码块、图片、LaTeX） | 采用 |
| Tiptap | 中（功能强，但 Markdown 序列化要自己接） | 备选 |

实际成本：Crepe 会带进 ProseMirror + Vue + KaTeX + CodeMirror，包体偏大。
本项目做了两件事压体积：

1. 用 esbuild `alias` 把 `@codemirror/language-data`（全量语言包，约 900KB）换成 `src/editor/languages.js` 里的 9 种常用语言；
2. 关闭用不到的 Crepe 功能（TopBar / AI 默认就是关的）。

结果：`app.js` 从 3018KB 降到 2057KB（gzip 1008KB → 674KB），`app.css` 16KB gzip。

结论：**划算**。纯文本侧用 CodeMirror 6 + remark，所见即所得侧用 Crepe，两边通过一份 Markdown 文本同步，各自都用成熟实现，省掉的是最难写的那部分。

## 实现要点

- **一份 Markdown 文本是唯一数据源**：切到所见即所得时把源码 `setMarkdown` 给 Crepe；切回来时用 `crepe.getMarkdown()` 覆盖 CodeMirror 文档。
- **功能区一套命令、两种实现**：`src/ribbon.js` 只发命令 id（`bold`/`h2`/`table`…），`src/editor/text.js` 用文本操作实现，`src/editor/wysiwyg.js` 映射到 Milkdown 命令。
- **Crepe 命令按名字调用**：Crepe 自带的 bundle 与 `@milkdown/preset-*` 独立包里的命令 key 不是同一实例，用 key 对象查会抛 `Context not found`，因此走 `commands.call('ToggleStrong', payload)`。
- **切模式不丢选区**：功能区按钮 `mousedown` 时 `preventDefault()`，避免抢走编辑器焦点。
- **预览安全**：remark 渲染后过 `rehype-sanitize`，允许高亮 class 与任务列表复选框，屏蔽脚本。
- **响应式**：`@media (max-aspect-ratio: 1/1)` 判定竖屏 → 上下分屏，分隔条改 `row-resize`；窄屏收起次要文字、功能条可横向滚动。

## 快捷键（纯文本模式）

| 操作 | 快捷键 |
| --- | --- |
| 加粗 / 斜体 / 删除线 | `Ctrl+B` / `Ctrl+I` / `Ctrl+Shift+X` |
| 行内代码 / 链接 | `Ctrl+E` / `Ctrl+K` |
| 标题 1~3 / 正文 | `Ctrl+Alt+1~3` / `Ctrl+Alt+0` |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Shift+Z` |
| 查找 | `Ctrl+F` |

## 已知限制

- 按要求**不做保存**，刷新即恢复示例文档；`Ctrl+S` 会给一句提示。
- 表格经过所见即所得模式往返后，Crepe 会把列宽对齐（`| --- |` 变成带空格的等宽对齐），这是 Markdown 序列化的正常行为。
- 代码块语言只保留了 JS/TS、Python、HTML、CSS、JSON、SQL、YAML、XML、Markdown 九种（体积考虑，可在 `src/editor/languages.js` 里增删）。
