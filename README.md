# 广学五题坊 · Markdown 编辑器

为 gxwtf.cn 做的 Markdown 编辑器静态页面：**纯文本（语法高亮）+ 预览** 与 **所见即所得（像 Word 一样排版）** 两种模式。顶部一行品牌栏，第二行是 Word 式功能区，最右侧切换模式。

- 纯文本模式：CodeMirror 6 编辑 Markdown，右侧用 **remark** 渲染实时预览
- 所见即所得模式：Milkdown Crepe（ProseMirror）直接排版
- 横屏左右分屏、竖屏上下分屏，中间分隔条可拖动
- 保存到浏览器缓存；可导出 Markdown / HTML / PDF（4 套样式）
- 图标全部来自 `icons/*.svg`，深浅色跟随 gxwtf.cn 的深红设计语言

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

## 支持的 Markdown 语法

| 能力 | 纯文本 + 预览 | 所见即所得 |
| --- | --- | --- |
| GitHub 风格（表格 / 删除线 / 任务列表 / 自动链接 / 脚注） | ✅ remark-gfm | ✅ Milkdown GFM |
| 标题锚点（h1~h6，悬停出现 #） | ✅ rehype-slug + 自写锚点插件 | ✅ 标题自带 id |
| emoji 短代码 `:smile:` | ✅ remark-gemoji | ✅ 同一插件 |
| LaTeX：`$行内$` / `$$行间$$` | ✅ remark-math + rehype-katex | ✅ 行内用 Crepe；行间是自写的数学块节点（KaTeX 渲染，双击可改源码） |
| 视频：独占一行的 YouTube / Bilibili 链接 → 播放器 | ✅ 自写 remark 插件 | ✅ 自写 ProseMirror 节点 |
| 标题 1~6 / 正文 | ✅ | ✅ |

关于视频：支持 `bilibili.com/video/BV…`、`youtube.com/watch?v=…`、`youtu.be/…`、`youtube.com/shorts/…`，以及 `.mp4/.webm/.ogg/.mov` 直链。链接要单独占一行才会变播放器，行内链接仍然是普通链接。

## 保存 / 导出 / 查找

**保存**：点功能区「保存」或 `Ctrl+S`，内容写入 `localStorage`（键 `gxwtf-md:doc`），下次打开自动恢复，包含上次用的编辑模式。编辑时 800ms 自动保存，状态栏显示「已保存 时:分:秒」。

**查找**：纯文本模式调用 CodeMirror 原生搜索面板（`Ctrl+F`，支持高亮全部匹配）；所见即所得模式是右上角浮动查找栏，Enter 下一个、Shift+Enter 上一个。

**导出**（功能区「导出」）：

| 格式 | 单文件 | ZIP |
| --- | --- | --- |
| Markdown | `.md` | `.md` + `images/` |
| HTML | 单文件，图片内嵌为 data URL | `index.html` + `images/` |
| PDF | 打开打印面板，选「另存为 PDF」 | — |

HTML / PDF 可选 4 套样式：**纯文本+预览风格**（本站预览排版）、**所见即所得风格**（Crepe frame 的宽松排版）、**GitHub 风格**、**VS Code 风格**（深色）。公式会带上 KaTeX 样式（字体走 CDN，离线时降级为系统字体）。

## 插入图片

功能区「图片」支持两种方式：

1. **图床链接**：提示已内置——「如果想要使用链接，请先将图片上传到任意图床。」
2. **本地图片**：选文件后按相对路径 `images/xxx.png` 写入 Markdown，图片本身存在 IndexedDB 里；预览与所见即所得用 objectURL 还原，导出时打进 ZIP（单文件 HTML 则内嵌为 data URL）。

## 样式来源

配色与排版取自 gxwtf.cn 的实际计算样式，主色是**深红**（不是品红）：

| 用途 | 取值 |
| --- | --- |
| 主色 | `#a31f34`（站点 `.cs-primary`），悬停 `#87182a` |
| 暗色主色 | `#d94255`（深红在深色底上提亮一档） |
| 正文 / 次要 / 弱化文字 | `#1f2329` / `#5c636e` / `#68707a` |
| 分隔线 | `#e9eaee`、`#dee0e5` |
| 表格线 / 表头 | `#9aa1ac` / `#e9ebf0`（暗色 `#58616e` / `#262d37`） |
| 字体栈 | `-apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", …` |
| 圆角 | 面板 14px、按钮 9px、胶囊 999px |
| 深色 | 面板 `#171a1f`、底色 `#0f1115`、文字 `#e8eaed` |

图标使用 lucide（站点本身也用 lucide），统一放在 `icons/`，构建时内联成字符串，因此能跟随 `currentColor` 变色，也没有额外请求。左上角 logo 是纯色扁平图标（`icons/logo.svg`）。

## 目录结构

```
index.html                  页面骨架（顶栏 / 功能区容器 / 双栏 / 状态栏）
icons/*.svg                 全部 SVG 图标（唯一来源，来自 lucide）
scripts/build-icons.mjs     icons/*.svg → src/icons.generated.js（内联字符串）
scripts/build.mjs           esbuild 打包 + 裁剪 KaTeX 旧格式字体
scripts/serve.mjs           零依赖静态服务器
src/main.js                 入口（样式导入顺序：Crepe 主题 → 本站样式）
src/app.js                  装配：模式切换、分屏、状态栏、保存/导出/查找
src/ribbon.js               功能区按钮定义与按下状态同步
src/storage.js              文档保存到 localStorage
src/assets.js               本地图片（IndexedDB + objectURL + zip 收集）
src/emoji.js                emoji 字符 ↔ `:shortcode:`
src/search.js               纯文本 / 所见即所得两种查找
src/export/themes.js        4 套导出样式
src/export/html.js          生成可独立打开的 HTML
src/export/index.js         下载 / zip / 打印 PDF
src/export/dialog.js        导出选项弹窗
src/markdown.js             remark 流水线（gfm / gemoji / math / 视频 / 锚点 / katex / sanitize）
src/markdown/video.js       视频链接识别与 mdVideo 节点
src/editor/text.js          CodeMirror 6 编辑器与 Markdown 命令
src/editor/wysiwyg.js       Milkdown Crepe 编辑器与命令映射
src/editor/video-node.js    所见即所得里的视频节点（$node + $view + $remark）
src/editor/math-node.js     所见即所得里的行间公式节点（KaTeX 渲染 + 双击编辑）
src/editor/languages.js     代码块可选语言
src/dialog.js               输入弹窗 / 语法面板 / 轻提示
src/theme.js                深浅色（跟随系统 + 手动切换）
src/sample.js               首屏示例文档
src/styles/tokens.css       设计令牌
src/styles/app.css          外壳布局与响应式
src/styles/content.css      正文排版、CodeMirror 主题、Crepe 变量覆写
assets/                     构建产物（app.js / app.css / KaTeX woff2 字体）
_temp/                      临时文件（gitignore）
```

## 关于字体：需要额外上传吗

**不需要额外上传任何字体文件**，但 `assets/KaTeX_*.woff2` 要跟着一起部署。

- 界面正文用的是**系统字体**（`-apple-system`、PingFang SC、微软雅黑…），由访问者的操作系统提供，零上传、零请求。
- 唯一的自带字体是 LaTeX 公式用的 **KaTeX 字体**：20 个 woff2，共约 250KB，由 `assets/app.css` 以相对路径 `url("./KaTeX_xxx.woff2")` 引用。**只要部署时把整个 `assets/` 目录一起传上去就行**，不用单独配置字体服务。
- 如果站点不用 LaTeX，可以把 Crepe 的 Latex 特性关掉，这些字体和 katex 代码就不会出现在构建产物里。

## 一点评估：为什么用 Milkdown Crepe

需求是「像 Word 那样的界面」，也就是 WYSIWYG。可选方案：

| 方案 | 工作量 | 结果 |
| --- | --- | --- |
| 自己用 ProseMirror 搭 schema + 工具栏 | 大（表格、列表、粘贴、撤销都要自己接） | 最可控，但一两千行起步 |
| **Milkdown Crepe** | 小（开箱：块级手柄、气泡工具条、表格、代码块、图片、LaTeX） | 采用 |
| Tiptap | 中（功能强，但 Markdown 序列化要自己接） | 备选 |

实际成本：Crepe 会带进 ProseMirror + Vue + KaTeX + CodeMirror，包体偏大。本项目做了三件事压体积：

1. 用 esbuild `alias` 把 `@codemirror/language-data`（全量语言包，约 900KB）换成 `src/editor/languages.js` 里的常用语言；
2. 构建后删除 KaTeX 的 woff/ttf，只留 woff2（1.03MB → 0.25MB）；
3. 关闭用不到的 Crepe 功能（TopBar / AI 默认就是关的）。

结果：`app.js` 约 2.5MB（gzip 820KB），`app.css` 约 98KB（gzip 16KB），字体 250KB。

结论：**划算**。纯文本侧用 CodeMirror 6 + remark，所见即所得侧用 Crepe，两边通过一份 Markdown 文本同步，各自都用成熟实现，省掉的是最难写的那部分。

## 实现要点

- **一份 Markdown 文本是唯一数据源**：切到所见即所得时把源码 `setMarkdown` 给 Crepe；切回来时用 `crepe.getMarkdown()` 覆盖 CodeMirror 文档。
- **功能区一套命令、两种实现**：`src/ribbon.js` 只发命令 id（`bold`/`h2`/`table`…），`src/editor/text.js` 用文本操作实现，`src/editor/wysiwyg.js` 映射到 Milkdown 命令。
- **Crepe 命令按名字调用**：Crepe 自带的 bundle 与 `@milkdown/preset-*` 独立包里的命令 key 不是同一实例，用 key 对象查会抛 `Context not found`，因此走 `commands.call('ToggleStrong', payload)`。
- **追加 remark 插件要用 `$remark()`**：直接 `ctx.update(remarkPluginsCtx)` 会赶在解析器创建之后执行，等于没生效。
- **行间公式单独做了节点**：Crepe 会把 `$$…$$` 解析成 `language=LaTeX` 的**代码块**，所见即所得里看起来就是“公式被当成代码”。`src/editor/math-node.js` 把这种代码块转回数学块节点，用 KaTeX 渲染，双击弹窗改 TeX，序列化回 `$$…$$`。
- **面板用 `overflow: clip` 而不是 `hidden`**：`hidden` 的容器仍然可以被锚点跳转“程序滚动”，点脚注会把整个面板滚走，看起来像只渲染了半屏。预览里的页内链接改为自己滚动预览区。
- **切模式不丢选区**：功能区按钮 `mousedown` 时 `preventDefault()`，避免抢走编辑器焦点。
- **预览安全**：remark 渲染后过 `rehype-sanitize`（`clobberPrefix: ''`，否则标题 id 会被加前缀导致锚点失效），允许高亮 class、任务列表复选框、视频 iframe。**KaTeX 的 span/div 必须放开 `className` 与 `style`**——它靠 `mord`/`struts`/`vlist`/`mfrac` 这些类名和内联 `top:-3.06em` 之类定位排版，只放行 `katex*` 前缀的类会让公式塌成一行平文本（上标变普通数字、分式不分层）。
- **响应式**：`@media (max-aspect-ratio: 1/1)` 判定竖屏 → 上下分屏，分隔条改 `row-resize`；窄屏收起次要文字、功能条可横向滚动。

## 快捷键（纯文本模式）

| 操作 | 快捷键 |
| --- | --- |
| 保存 | `Ctrl+S` |
| 查找 | `Ctrl+F` |
| 加粗 / 斜体 / 删除线 | `Ctrl+B` / `Ctrl+I` / `Ctrl+Shift+X` |
| 行内代码 / 链接 | `Ctrl+E` / `Ctrl+K` |
| 标题 1~6 / 正文 | `Ctrl+Alt+1~6` / `Ctrl+Alt+0` |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Shift+Z` |

## 代码块语言

JavaScript / TypeScript、Python、C、C++、C#、HTML、CSS、JSON、SQL、YAML、XML、Markdown。
要增删改 `src/editor/languages.js`（新增语言需要对应 CodeMirror 语言包）。

## 已知限制

- 保存写在浏览器 `localStorage`：换浏览器/清缓存就没了，需要长期保存请用「导出」。
- 本地图片存在 IndexedDB，体积受浏览器配额限制；单文件 HTML 导出会把图片内嵌成 base64，文件会变大。
- PDF 走浏览器打印面板（矢量文字、可分页），不依赖任何 PDF 库，因此需要用户在面板里点「另存为 PDF」。
- 表格经过所见即所得模式往返后，Crepe 会把列宽对齐（`| --- |` 变成带空格的等宽对齐），这是 Markdown 序列化的正常行为。
- 视频只在「链接独占一行」时嵌入；行内链接保持为普通链接。
- emoji 在所见即所得里显示为字符，切回纯文本/导出时会自动还原成 `:shortcode:`。
