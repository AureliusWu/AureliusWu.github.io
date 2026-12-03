# AGENTS.md

## 项目识别

- 目录名：`AureliusWu.github.io`
- 中文名：主页
- 用户说「主页」时，指本项目。
- 线上形态：AureliusWu 的 GitHub Pages 个人项目索引页。

## 项目定位

主页是面向招聘与项目展示的轻量个人作品集，当前方向为「AI 产品与应用」。说明个人项目的需求、流程设计、AI 辅助开发、技术取舍与交付内容，不承载应用业务逻辑。

## 技术结构

- 静态 HTML 主页及五个公开项目案例页，案例页包含 Demo 视频。
- CSS 内联。
- 零运行时外部依赖、零构建流程；浏览器回归只在开发/CI 环境安装 Playwright。
- 入口文件：`index.html`。
- 界面示意预览：内联 SVG，不展示实时业务数据。
- Demo 清单：`demos/catalog.json`；播放页：`demos/*.html`；视频、封面和字幕：`demos/media/`。
- 文档：`README.md`、`CHANGELOG.md`。
- 版本来源：`VERSION`。
- 静态门禁：`node --test scripts/project-card.test.mjs`、`node scripts/check-portfolio-sync.mjs`、`node scripts/check-homepage.mjs`。

## 开发规则

- 保持页面轻量，不引入框架、构建工具或大体积资源。
- 修改项目卡片时，核对项目名称、链接、描述和状态。
- 主页只做索引和品牌展示，不复制项目业务逻辑。
- 视觉保持克制、清爽、浅色主题。
- 司忆与 ImageLore 作为代表项目首先展示，其余项目保留完整入口。联系方式使用公开 GitHub 主页；未指定公开邮箱或简历时不得添加猜测内容或占位按钮。
- 案例内容应核对当前项目资料，写清需求、项目工作、实现取舍与使用条件；不得编造用户量、收益、性能指标或验收结果。内容依据见 `docs/portfolio-content.md`。
- 依据记录核对日期、完整主线 SHA 和固定提交的实现链接；源码能力、在线可用、安装包与正式发行分别说明。不得把候选、历史安装包或静态页面 HTTP 成功写成完整应用验收。
- 桌面优先保持紧凑总览，手机使用可读的单列布局并允许自然滚动；不得为塞进一屏而压缩文字或按钮。Demo 触控目标不小于 44 × 44 CSS 像素，核对较矮视窗、横屏和放大字体。
- 每个项目使用单个 `a.project-card` 包裹标题和预览，标题为 `h2`；禁止嵌套链接。`data-project` 使用下方仓库名。
- `article.project-item` 包裹项目卡片与并列的 `a.demo-link`，Demo 按钮不可放进项目链接内。
- 所有卡片先进入公开案例页；Demo 按钮进入该页的 `#demo` 区域。三个 Web 应用入口放在案例页，外部应用暂时不可用不应阻断项目介绍。
- 首页保留八个固定应用入口；公开仓库清单和首页计数由同步器生成。完整列表置于 `repositories.html`，数量变化不应影响桌面一屏布局；不要手工改生成目录或用私有仓填充公开列表。
- Demo 为明确标注的功能示意视频，非实际操作录屏；不使用真实持仓、私有任务或用户图片数据。
- 视频使用单段不超过 1 MiB 的 H.264 MP4、fast-start 和中文字幕；播放页使用 `controls playsinline preload="none"`，不自动播放。主页不加载视频资源。
- SVG 预览使用 `preview-image` 类、`role="img"` 及非空 `title`，保证键盘与辅助技术可使用。
- 发布前通过静态门禁并在浏览器验证布局、标题/预览/Demo 跳转、键盘焦点和视频播放。
- 首页 HTML 不超过 24 KiB，gzip 不超过 6.5 KB；首屏只允许加载同源 SVG / ICO 站点图标，不加载脚本、外部字体或视频。性能结论应区分文档体积和外部网络连接耗时。

## 版本管理

- 主页独立使用语义化版本；首个受管版本为 `1.0.0`（2026-10-01）。
- 同步维护 `VERSION`、HTML 的 `meta[name="application-version"]` 和可见 `span#site-version`；前两处使用裸版本号，后者带 `v` 前缀。
- 每次发布更新 `CHANGELOG.md` 与 `README.md`，验收后使用同版本 Git 标签。
- 主页版本不代表所链接应用的版本，不在入口中硬编码未经核实的应用版本。
- Portfolio Sync 使用公开来源同时生成 `data/projects.json`、卡片、案例版本段、正式发布入口和 README 项目状态；更新时使用同步器。案例正文描述已核对的能力，具体版本与验收限制放在生成区域或带固定来源的历史资料中。
- GitHub Pages 发布源为 GitHub Actions。普通 `main` 推送与定时同步走同一个显式部署工作流；验证线上 `portfolio-build.json` 与精确文件内容。

## 项目映射

- `FundVal`：蜉蝣基金。
- `fund-compass`：司南基金。
- `News`：全球新闻。
- `Agent`：司忆。
- `ImageLore`：ImageLore。
- 五个卡片均链接到公开 `demos/*.html` 案例页，无需 GitHub 账号即可浏览；前三个案例页提供 GitHub Pages 应用入口。
- 五个项目的源码链接均使用公开入口。桌面项目的安装入口只指向已核实的 GitHub Release，区分源码候选、最新公开安装包和设备验收范围。
- 公开仓库不解除应用业务鉴权。司南私人 owner 数据与决策面板仍有权限限制；新闻 AI 摘要/翻译未启用，热度不代表事实可信度。

## 项目边界

用户说「蜉蝣基金」「司南基金」「全球新闻」「司忆」或「ImageLore」时，应切换到对应仓库，不要在主页仓库改应用功能。`pan`（盘中宝）也是独立仓库，当前不在主页的五个入口中。
