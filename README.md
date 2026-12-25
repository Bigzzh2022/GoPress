# Firefly

一个以 Markdown 为内容源的博客系统：Go 后端负责内容管理、搜索、配置与第三方数据代理，React 前端实现 Firefly 主题的公开博客与集中管理后台。

当前仓库仅保留 **Firefly 架构**（Go module `firefly` + React SPA）。早期 GoPress 旧技术路线（`module gopress`、GORM + MySQL + Redis + JWT 及 SSE 构建链路）的源码已从工作区移除，历史版本如需查阅可从 Git 提交记录获取。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端语言 | Go 1.25（位于 `server/`，module `firefly`） |
| Web 框架 | Gin |
| 数据库 | SQLite（`modernc.org/sqlite`，纯 Go 驱动） |
| 搜索 | Bleve + gojieba 中文分词（无 cgo 环境自动降级为纯 Go 分词） |
| Markdown | 服务端 goldmark + Chroma（RSS、动态与预览）；前端 `react-markdown`（GFM、KaTeX、highlight.js、图表与扩展节点） |
| 时区数据 | 内嵌 `_ "time/tzdata"`，无系统 tzdata 的最小容器与 `-trimpath` 二进制也能正确加载 IANA 时区 |
| 日志 | `log/slog` JSON 结构化日志（含 request id） |
| 前端 | React 19 + TypeScript 5.8 + Vite 6 |
| 路由 | React Router 7（`createBrowserRouter` + loader） |
| 样式 | Tailwind CSS 4（基础层）+ Firefly 主题样式与扩展样式表 |
| 数据请求 | axios + Zod 校验 + TanStack Query（统一收敛在 `web/src/lib/`） |
| 后台 UI | Ant Design 5 + Vditor 离线运行时编辑器 |
| 状态 | Zustand（会话状态与 UI 折叠状态） |
| 按需图表/模型 | Mermaid、PlantUML 图片渲染、`oh-my-live2d`、`@esotericsoftware/spine-player`（全部动态 `import()` 懒加载，不进首屏主包） |

## 功能

- **内容**：Markdown + frontmatter，文件即文章，支持置顶、草稿、密码保护、定时发布（到期自动公开，无需构建）与回收站恢复
- **分类与标签**：SQLite 独立注册表，后台「分类管理」「标签管理」支持新增、编辑、重命名（自动同步文章 frontmatter）与引用保护/替换删除；首次启动自动导入现有文章、草稿与回收站中的历史值；文章编辑器只能选择已有项
- **检索**：Bleve 全文索引 + 中文分词，搜索开关同时约束搜索页、搜索弹层与文章列表 `search` 查询参数；后端二次过滤草稿与未到期文章，防止索引泄露
- **媒体库**：支持图片与音频上传（如本地音乐曲目），单文件上限 128 MB；支持类型筛选、文件名关键字搜索、文章引用检测（被引用文件默认 409 拦截删除，可确认后强制删除）
- **评论**：第三方提供方（Waline / Twikoo / Giscus / Disqus / Artalk），在「站点设置 → 功能配置 → 评论系统」集中配置，支持自定义脚本/样式地址、表情包、语言与访客计数等扩展参数
- **Firefly 文档四组配置**：站点设置的四个一级分组与官方文档「基础配置 / 功能配置 / 页面配置 / 扩展功能」一一对应（32 个模块单事务保存）：含访客显示设置面板（默认关闭）、四种壁纸模式与背景视频、水波/渐变/打字机参数、侧边栏 11 类组件（广告、日历热力图、音乐、文章目录、最新动态等）、字体/代码块/随机封面/Mermaid/PlantUML、樱花、统计、Live2D/Spine 等
- **文档页面集合**：动态、友链、相册（含密码保护相册）、打赏、书签导航、项目、文章系列、留言板、订阅说明页与追番收藏（Bangumi / VNDB / MyAnimeList / 哔哩哔哩）公开页面与对应 `features` 开关；控制端「页面内容」统一管理动态/友链/相册/项目条目（前台开关关闭页面时不影响后台维护，直达页面 URL 渲染 404 且不预取数据）
- **阅读体验**：文章目录、代码折叠与明暗双主题高亮/语言角标、KaTeX 公式、提醒框（`> [!NOTE]`、`:::note`、`!!! note`，含可折叠 `details`）、剧透文本 `:spoiler[...]`、GitHub 仓库卡片、YouTube/Bilibili 白名单视频嵌入、文章系列导航、沉浸阅读（Esc 退出并恢复滚动位置）
- **后台结构**：工作台；内容管理（文章、分类、标签、页面内容、媒体库）；站点管理（站点设置、检查更新）；旧「个人资料」「评论设置」链接自动跳转至「站点设置」对应标签页
- **检查更新 / 同步上游**：对比 GitHub 上游分支提交、查看更新说明与差异链接；通过独立 `updater` 容器代理执行真实代码/镜像同步与健康检查，任务进度通过轮询任务接口获取（不使用 SSE）
- **安全**：Argon2id 密码哈希、SQLite `sessions` 会话令牌 + `X-CSRF-Token` 双提交、登录限流、令牌仅接受 `Authorization` 请求头（禁止 URL 参数传令牌）、上传魔数嗅探与大小上限、媒体引用检测；Docker socket 只挂载给独立 `updater` 服务，不挂载给 API

## 目录结构

```
.
├── server/                 # Firefly Go 后端（独立 Go module：firefly）
│   ├── cmd/firefly-api/    # 程序入口（main.go，含内嵌时区库与 ldflags 版本注入）
│   ├── internal/
│   │   ├── api/            # 路由、handler、32 模块配置 Schema 与校验、第三方代理
│   │   ├── buildinfo/      # 运行版本/commit/构建时间（供检查更新读取）
│   │   ├── config/         # config.yaml + FIREFLY_* 环境变量加载
│   │   ├── content/        # Markdown 加载、frontmatter、slug、系列、回收站
│   │   ├── middleware/     # Bearer 认证、CSRF、CORS、日志、登录限流
│   │   ├── response/       # 统一响应信封 { code, message, data } 与业务错误码
│   │   ├── search/         # Bleve 索引与中文分词
│   │   └── store/          # SQLite 连接与版本化迁移（internal/store/migrations/*.sql）
│   ├── content/posts/      # 默认文章目录（容器内挂载到 /app/content/posts）
│   ├── Makefile            # 后端子目录快捷命令
│   └── Dockerfile          # api 镜像（CGO 开启构建 gojieba，debian-slim 运行时）
├── web/                    # React 前端（公开站点 + 管理后台）
│   ├── scripts/            # copy-vditor.mjs（构建前把 Vditor 资源复制到 public/vditor）
│   └── src/
│       ├── app/            # 路由（router.tsx）、功能门控（FeatureGate）、查询客户端
│       ├── lib/            # 唯一数据层：api.ts（公开）、admin.ts（后台）、module-mappers.ts、errors.ts
│       ├── components/     # firefly/ 主题组件、markdown/ 扩展渲染、music/、admin/ 表单区块
│       ├── layouts/        # PublicLayout / AdminLayout
│       ├── pages/public/   # 公开页面（含动态、友链、相册、项目、系列、追番等）
│       ├── pages/admin/    # 后台页面
│       ├── styles/         # firefly.css 与 firefly-extensions.css
│       └── styles.css      # 全局基础样式、登录页与后台管理界面样式
├── deploy/                 # deploy.sh 一键部署、nginx.conf、frontend.Dockerfile、updater.Dockerfile / updater.sh
├── docker-compose.yml      # api、web、updater 三个服务；文章/SQLite/媒体文件使用独立命名卷
├── Makefile                # 顶层快捷命令（dev-api / dev-web / test / vet / build / docker-*）
└── .github/workflows/      # ci.yml 与 publish.yml
```

## 快速开始

### Docker Compose（推荐）

```bash
git clone https://github.com/Bigzzh2022/GoPress.git
cd GoPress
cp .env.example .env
# 修改 .env 中的 FIREFLY_ADMIN_PASSWORD
docker compose pull
docker compose up -d
```

访问 `http://<服务器IP>:3000`，后台位于 `http://<服务器IP>:3000/admin`。

### 一键部署脚本

```bash
sudo bash deploy/deploy.sh
```

脚本会安装 Docker、拉取代码、生成 `.env`（自动生成随机管理员密码并写入 `chmod 600` 的 `.env`）、启动容器并做健康检查。支持的环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_DIR` | `/opt/firefly` | 部署目录 |
| `PUBLIC_PORT` | `3000` | 对外端口 |
| `PUBLIC_IP` | 自动检测 | 公网 IP |
| `FIREFLY_ADMIN_USER` | `admin` | 管理员用户名 |
| `FIREFLY_ADMIN_PASSWORD` | 自动生成 | 管理员密码 |
| `USE_PREBUILT` | `1` | `1` 拉取 GHCR 预构建镜像（失败自动回退源码构建），`0` 强制本地源码构建 |
| `SKIP_DOCKER_INSTALL` | `0` | `1` 禁止脚本自动安装 Docker |

### 本地开发

后端（默认监听 `:8080`）：

```bash
cd server
FIREFLY_ADMIN_PASSWORD=dev-password go run ./cmd/firefly-api
```

前端（Vite 开发服务器默认 `http://localhost:5173`，自动代理 `/api`、`/uploads` 与 RSS 等根路径到 `:8080`）：

```bash
cd web
npm ci
npm run dev
```

- 后端默认 CORS 白名单已包含 `http://localhost:3000`、`http://127.0.0.1:3000`、`http://localhost:5173`、`http://127.0.0.1:5173`，开箱即可联调；自定义端口可用 `FIREFLY_ALLOWED_ORIGINS`（逗号分隔）覆盖。
- `npm run dev` 与 `npm run build` 都会先执行 `prepare:vditor`（`scripts/copy-vditor.mjs`）把编辑器运行时复制到 `web/public/vditor`，该目录已 gitignore，无需手工提交。
- 在 Unix-like 环境（或已安装 GNU make 的 Windows 环境）可直接使用根目录 `Makefile`：`make dev-api`、`make dev-web`、`make test`、`make vet`、`make build`；Windows 未安装 make 时直接运行上面的 `go` / `npm` 原生命令即可。

## 环境变量

后端所有配置都可用 `FIREFLY_` 前缀的环境变量覆盖（也可写 `server/config.yaml`，参考 `server/config.example.yaml`）。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `FIREFLY_ADDR` | `:8080` | 监听地址 |
| `FIREFLY_DATA_DIR` | `data` | SQLite 与 Bleve 搜索索引目录 |
| `FIREFLY_CONTENT_DIR` | `content/posts` | Markdown 文章目录（同级 `trash` 目录为回收站） |
| `FIREFLY_UPLOADS_DIR` | `uploads` | 媒体文件目录 |
| `FIREFLY_ADMIN_USER` | `admin` | 管理员用户名 |
| `FIREFLY_ADMIN_PASSWORD` | `admin123` | **生产环境必须修改** |
| `FIREFLY_SESSION_TTL` | `12h` | 会话有效期（支持 `time.Duration` 格式，如 `24h`） |
| `FIREFLY_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173` | CORS 白名单（逗号分隔） |
| `FIREFLY_BASE_URL` | 空 | 站点绝对地址，用于生成 RSS / OG 绝对链接（也可在站点设置中使用站点 URL） |
| `FIREFLY_UPSTREAM_REPOSITORY` | `Bigzzh2022/GoPress` | 上游 GitHub 仓库（`owner/repo`） |
| `FIREFLY_UPSTREAM_BRANCH` | `main` | 检查与同步的目标分支 |
| `FIREFLY_UPSTREAM_API_BASE` | `https://api.github.com` | GitHub API 根地址（网络受限时可指向兼容 API 镜像） |
| `FIREFLY_GITHUB_TOKEN` | 空 | 可选 GitHub Token，用于提高检查更新的 API 限额（仅放服务端 `.env`） |
| `FIREFLY_UPDATE_COMMAND` | 空 | 高级用法：显式指定后改用该自定义命令执行同步（在 API 进程内执行） |
| `FIREFLY_DEPLOY_DIR` | 当前目录 | `FIREFLY_UPDATE_COMMAND` 的工作目录 |

Compose 部署常用变量：

| 变量 | 说明 |
| --- | --- |
| `FIREFLY_ADMIN_USER` / `FIREFLY_ADMIN_PASSWORD` / `FIREFLY_SESSION_TTL` / `FIREFLY_BASE_URL` | 透传给 API 容器，见 `.env.example` |
| `GOPRESS_TAG` | GHCR 镜像标签，默认 `latest`（也可固定为 `sha-xxxxxxx`） |

## 内容与 frontmatter

文章放在 `server/content/posts/*.md`（容器内 `/app/content/posts`），**文件名即 slug**，也可在 frontmatter 或后台改 slug。

```markdown
---
title: 欢迎使用 Firefly
published: 2025-01-15T00:00:00Z
updated: 2025-01-15T00:00:00Z
description: 列表页与 SEO 使用的摘要
image: /uploads/cover.png   # 也可填 "api" 使用随机封面 API 池
category: 公告              # 非空时须为「分类管理」中已有分类；手动放入目录的新值启动时会自动导入
tags:                       # 后台保存时须为「标签管理」中已有标签（最多 20 个）
  - Firefly
  - 入门
pinned: true
draft: false
lang: zh-CN
password: ""                # 非空则文章加密；正文与目录/版权/打赏/评论/相关推荐在解锁前不下发也不渲染
passwordHint: ""            # 密码提示，显示在访客密码输入框上方
comment: true               # 单篇覆盖全局评论开关
author: ""                  # 文章作者（留空使用个人资料名称）
series: ""                  # 所属系列名称（精确匹配归组）
seriesOrder: 1              # 系列内序号（0 为合法序号并优先排序），未设置排在最后
licenseName: ""             # 单篇覆盖许可证名称（可选）
licenseUrl: ""              # 单篇覆盖许可证链接（可选）
sourceLink: ""              # 文章来源/原文链接（可选）
---

正文支持 GFM 表格、代码块、KaTeX 公式、```mermaid 图表、```plantuml 图、提醒框、:spoiler[剧透] 与 GitHub 仓库卡片。
```

- 文章密码由后端在请求时校验后才下发正文（不在页面源码或接口响应中下发明文/密文正文）；访客正确解锁后密码缓存在 `sessionStorage`，同标签页刷新免重输。
- RSS / Atom 中的加密文章**只输出标题与显式 `description`**（未填摘要时输出固定加密提示文案），绝不回退截取正文。
- `PATCH /admin/posts/:slug` 中 `password` 省略表示保留原密码，传 `"password": ""` 表示清除密码。

删除文章会移动到 `content/trash`，可在后台回收站恢复。

## 部署

### 方式一：GHCR 预构建镜像

`main` 分支每次推送都会由 `publish.yml` 构建并推送三个镜像：

- `ghcr.io/bigzzh2022/gopress-api:latest`
- `ghcr.io/bigzzh2022/gopress-web:latest`
- `ghcr.io/bigzzh2022/gopress-updater:latest`

```bash
cd /opt/firefly
git fetch origin main --depth 1 && git reset --hard origin/main
docker compose pull
docker compose up -d
```

### 方式二：源码构建

```bash
docker compose up -d --build
```

### 方式三：裸机部署

后端二进制 + Nginx 托管 `web/dist`：

```bash
cd server && CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /usr/local/bin/firefly-api ./cmd/firefly-api
cd ../web && npm ci && npm run build   # 产物在 web/dist
```

> 搜索依赖的 gojieba 默认需要 cgo 与 C++ 编译环境；纯 Go 分词兜底可通过 `CGO_ENABLED=0` 构建（参见 `server/internal/search/segment_cgo.go` 与 `segment_nocgo.go` 构建标签）。

`/etc/systemd/system/firefly.service`：

```ini
[Unit]
Description=Firefly API
After=network.target

[Service]
User=firefly
WorkingDirectory=/opt/firefly
Environment=FIREFLY_ADMIN_PASSWORD=please-change-me
Environment=FIREFLY_DATA_DIR=/opt/firefly/data
Environment=FIREFLY_CONTENT_DIR=/opt/firefly/content/posts
Environment=FIREFLY_UPLOADS_DIR=/opt/firefly/uploads
ExecStart=/usr/local/bin/firefly-api
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Nginx 关键片段（完整 CSP、安全响应头与静态资源缓存策略请直接参考 `deploy/nginx.conf`）：

```nginx
client_max_body_size 128m;
root /opt/firefly/dist;
location /api/ { proxy_pass http://127.0.0.1:8080; proxy_read_timeout 60s; }
location /uploads/ { proxy_pass http://127.0.0.1:8080; }
location ~ ^/(rss\.xml|atom\.xml|llms\.txt)$ { proxy_pass http://127.0.0.1:8080; }
location / { try_files $uri $uri/ /index.html; }
```

生产 Nginx CSP 已放行常见评论 SDK（Waline/Twikoo/Giscus/Disqus）、统计脚本（GA/Clarity/Umami/51la）、Google Fonts 与 YouTube/B站嵌入；若评论 `jsUrl` 或统计 `scriptUrl` 使用自建第三方域名，请把该域名补入 `deploy/nginx.conf` 的 `script-src` / `style-src`。Live2D（Cubism asm.js 兼容）需要 `script-src` 中的 `'unsafe-eval'`；不使用 Live2D 时可在关闭模型后移除该项并去掉 `oh-my-live2d` 回源限制。

## CI/CD

| 工作流 | 触发 | 内容 |
| --- | --- | --- |
| `ci.yml` | push / PR | `server/` 下 `go vet ./...` + `go test ./...`；`web/` 下 `npm ci`、`npx tsc --noEmit`、`npm test -- --run`、`npm run build` |
| `publish.yml` | push `main` / 手动触发 | 构建并推送 GHCR 三个镜像：`gopress-api`（`server/Dockerfile`）、`gopress-web`（`deploy/frontend.Dockerfile`）、`gopress-updater`（`deploy/updater.Dockerfile`） |

本地等价命令：

```bash
cd server && go vet ./... && go test ./...
cd web && npx tsc --noEmit && npm test -- --run && npm run build
```

## 数据与备份

容器使用三个命名卷：

| 卷 | 容器路径 | 内容 |
| --- | --- | --- |
| `firefly_data` | `/app/data` | `firefly.db`（SQLite：会话、配置 overlay、分类/标签注册表、动态、友链、相册、项目、媒体元数据、同步记录）与 Bleve 索引 |
| `firefly_content` | `/app/content` | Markdown 文章与回收站 |
| `firefly_uploads` | `/app/uploads` | 上传的图片与音频文件 |

建议低峰期备份（三个卷一起备份，避免图片/音频文件丢失）：

```bash
docker compose stop api
docker run --rm -v firefly_data:/data -v firefly_content:/content -v firefly_uploads:/uploads \
  -v "$PWD":/backup alpine tar czf /backup/firefly-$(date +%F).tar.gz -C / data content uploads
docker compose start api
```

### 数据库迁移与兼容

SQLite 迁移按版本顺序自动执行（`server/internal/store/migrations/`），全部只增不改删：

- `0001`（初始建表）：配置、会话、动态、友链、相册、媒体、访问统计等基础表。
- `0002_taxonomy_and_sync.up.sql`：分类/标签注册表与同步任务记录表。
- `0003_firefly_pages.up.sql`：为 `dynamics` 增加 `location/published/content_md` 列并回填 `published = created_at`；为 `albums` 增加 `password/password_hint` 列；新建 `projects` 表。

迁移不会改写已有 Markdown 文件、`configs.overlay` 原文或有效登录会话。老库首次启动还会自动把文章 frontmatter 中的分类与标签导入注册表。

> 从早期 GoPress（MySQL）迁移：当前架构不再读取 MySQL/Redis。请从早期 Git 提交取出旧导出工具或手动将文章导出为带 frontmatter 的 Markdown 文件放入 `content/posts/`，然后启动服务自动完成迁移与分类/标签导入。

## 检查更新与同步上游

后台「检查更新」页面打开时会读取缓存并执行一次上游检查（服务端缓存 5 分钟），点击「检查上游更新」强制绕过缓存请求 GitHub。页面展示当前版本/commit、上游最新提交、落后提交数、待更新提交说明与 GitHub 对比链接。

「执行同步更新」有两种执行方式，按部署环境自动选择：

1. **宿主机更新代理（默认推荐）**：`docker-compose.yml` 中的 `updater` 服务持续写入心跳并监听共享数据卷中的任务队列。它独占 `/var/run/docker.sock`（API 容器不挂载 Docker socket），收到请求后：
   - 若工作目录是 Git 仓库：检查已跟踪文件无未提交修改 → `git fetch origin <branch>` → `git merge --ff-only origin/<branch>`（分叉时安全中止，绝不 `reset --hard` 覆盖本地修改；`.env` 等未跟踪文件不受影响）。
   - 拉取 `api web` 预构建镜像（拉取失败时回退本地源码构建），执行 `up -d --no-deps api web`。
   - 通过 Docker 内网轮询新版 API `/api/v1/health` 健康检查，并把实际运行镜像的 `revision` 标签作为最终版本写入结果。
   - 使用 `docker inspect` 自身容器的 compose 标签获取宿主机真实 `project` 名与 `working_dir`，避免 DinD 下相对卷路径解析到错误目录。
   - 状态、日志和心跳都保存在 `firefly_data` 卷中，**API 容器重启期间任务不丢失**；前端按任务 ID 轮询进度（断线自动重试），完成后提示刷新页面以加载新镜像中的 SPA 静态资源。
   - 若目录只有 compose 文件而非 Git 仓库（纯镜像部署），代理会直接按 compose 拉取并更新镜像。
   - 同步不改动 `firefly_content`（文章）与 `firefly_uploads`（媒体）卷；数据库与配置卷原样挂载保留。

2. **自定义命令模式（高级 / 裸机）**：服务端设置 `FIREFLY_UPDATE_COMMAND` 后，后台改为调用该命令并实时收集输出日志到任务状态，完成后重新加载 Markdown 与搜索索引。若脚本会立即终止当前 API 进程，建议使用宿主机代理模式以获得跨重启状态跟踪。

若代理未运行且未配置自定义命令，页面会明确提示原因并提供可复制的手动命令（不会伪造成功）。

## 接口概览

统一前缀 `/api/v1`（RSS/Atom/llms.txt 等固定根路径除外），响应格式 `{ "code": 0, "message": "ok", "data": ... }`，错误时 `code != 0` 且 `message` 为可读原因。管理接口需要 `Authorization: Bearer <token>`，非 GET/HEAD 写操作还需 `X-CSRF-Token`。

| 分类 | 接口 |
| --- | --- |
| 公开内容 | `GET /posts`（支持 `page/pageSize/category/tag/search/series/sort/pinned`；关闭搜索功能时忽略 `search`）、`GET /posts/:slug?unlockKey=`、`POST /stats/view` |
| 公开分类/标签/系列/元数据 | `GET /categories`、`GET /tags`、`GET /series`、`GET /search`、`GET /public/post-meta`（返回全部公开文章，不截断 100 条）、`GET /public/site-stats`、`GET /public/configs`（已脱敏第三方密钥）、`GET /public/configs/:key`、`GET /health` |
| 公开页面数据 | `GET /dynamics`、`GET /friends`、`GET /gallery/albums`、`GET /gallery/albums/:id/photos?password=`（或 `X-Album-Password` 头）、`GET /projects`、`GET /projects/:slug`、`GET /guestbook`、`GET /comments/config`、`GET /music/config`、`GET /music/playlist`（页面类接口受对应 `features` 开关控制，关闭时返回 404） |
| 第三方数据源代理（公开） | `GET /integrations/bangumi`、`GET /integrations/vndb`、`GET /integrations/mal`、`GET /integrations/bilibili`：服务端代理拉取外部收藏/追番数据，规范化卡片字段并缓存（带 stale 回退与明确错误提示）；VNDB `apiToken` 与 MAL `clientId` 仅在服务端使用，不会出现在 `/public/configs` |
| 订阅与固定根路径 | `/rss.xml`（RSS 2.0，兼容 `/api/v1/feed.xml`）、`/atom.xml`（兼容 `/api/v1/atom.xml`）、`/llms.txt`、`/api/dynamic.json` 与 `/api/v1/dynamics.json`（Firefly 动态 JSON 数组）、`/api/v1/og/:slug`（支持 `:slug.svg` 后缀，生成 1200×630 SVG 分享卡片）；前端提供 `/rss`、`/atom` 订阅说明页 |
| 认证 | `POST /auth/login`、`GET /auth/session`、`POST /auth/logout`（不支持 refresh token 轮换，也不接受 URL 参数传 token） |
| 后台文章 | `GET/POST /admin/posts`（列表支持 `keyword/status/category/tag`）、`GET/PATCH/DELETE /admin/posts/:id`（后台 `:id` 兼容 slug）、`GET /admin/posts/trash`、`POST /admin/posts/:id/restore`、`POST /admin/markdown/preview`；扩展字段支持顶层或 `frontmatter` 传入（`password`、`passwordHint`、`series`、`seriesOrder`、`author`、`licenseName`、`licenseUrl`、`sourceLink`） |
| 分类与标签 | `GET/POST /admin/categories`、`GET/PUT/PATCH/DELETE /admin/categories/:id`；`/admin/tags` 同理。引用计数含草稿与回收站；`DELETE` 支持 `force=true`、`replacement=<目标ID>`，被引用且未指定处理方式返回 409 |
| 页面内容管理（后台） | `GET/POST /admin/dynamics`、`PATCH/DELETE /admin/dynamics/:id`；`GET/POST /admin/friends`、`PATCH/DELETE /admin/friends/:id`；`GET/POST /admin/gallery/albums`、`PATCH/DELETE /admin/gallery/albums/:id`、`GET /admin/gallery/albums/:id/photos`、`POST/PUT /admin/gallery/albums/:id/photos`（支持换行 `urls` 与 `#` 注释）、`DELETE /admin/gallery/photos/:photoId`；`GET/POST /admin/projects`、`GET/PUT/PATCH/DELETE /admin/projects/:slug` |
| 媒体库 | `GET /admin/media`（支持 `page/pageSize/type=image\|audio/keyword`）、`POST /admin/media/upload`（multipart 字段 `file`，仅图片与音频，≤128 MB）、`DELETE /admin/media/:id`（支持 `force=true`，默认检查文章引用并返回 409） |
| 工作台与集中设置 | `GET /admin/dashboard`；`GET/PUT /admin/site/settings`：一次读写全部 32 个配置模块（`site, profile, navbar, sidebar, backgroundWallpaper, announcement, displaySettings, features, font, expressiveCode, comment, coverImage, musicPlayer, mermaid, plantuml, dynamic, friends, gallery, sponsor, bilibili, bangumi, vndb, mal, booknav, projects, license, sakura, analytics, live2dWidget, spineModel, feed, imageOptimization`）；PUT 在单个 SQLite 事务内提交并自动归一化 Firefly 文档嵌套写法（`src/common/homeText`、嵌套 `logo` 对象、`postList.meta/stats/grid`、`panel.overlaySwitchable`、`comment.type` 等），兼容原有扁平字段 |
| 检查更新 | `GET /admin/updates`、`GET /admin/updates/check?force=true`、`POST /admin/updates/sync`、`GET /admin/updates/tasks/:id` |
| 模块级兼容接口 | `GET /admin/configs`、`GET/PUT /admin/configs/:key`、`DELETE /admin/configs/:key/overlay`、`PUT /admin/comments/config`、`PUT /admin/music/config` 保留（与集中设置读写同一个 `configs` overlay 存储） |

旧构建链路接口（`POST /admin/site/build`、SSE 构建日志接口以及旧构建状态兼容接口 `GET /admin/site/status`）均已移除，访问返回 404；`/api/v1/auth/refresh` 在会话令牌架构中不存在。生产 Nginx 已配置 `/rss.xml`、`/atom.xml`、`/llms.txt` 反代与对应 CSP 放行规则，上传体积上限前后端统一为 128 MB。

## 安全设计说明

仓库早期根目录曾有一份针对旧 GoPress（JWT + Redis + MySQL）代码的安全审计报告 `security_best_practices_report.md`，其中提到的 `JWT_SECRET`、Redis refresh token、`ADMIN_EMAIL` 等问题在当前架构中均不适用，已随旧代码一并删除。当前架构的安全基线如下：

- **口令与会话**：管理员密码只从 `FIREFLY_ADMIN_PASSWORD` / `config.yaml` 读取（不会写入 SQLite 建默认弱口令账号），登录校验使用带随机盐 Argon2id 哈希与常量时间比较；会话令牌（32 字节随机 hex）与 CSRF Token（24 字节）持久化在 `sessions` 表并按 `expires_at` 过期清理。
- **认证与 CSRF**：令牌仅通过 `Authorization: Bearer` 请求头读取；后台写操作强制校验 `X-CSRF-Token`；登录接口带独立限流中间件；API 容器在 Compose 中只绑定 `127.0.0.1:8080`，外部只能经 Nginx（含安全响应头与 CSP）访问。
- **内容安全**：服务端 Markdown 渲染过滤原始 HTML；前端 Markdown 组件默认 `skipHtml`，第三方评论配置 URL、书签/项目外链、背景视频/音乐链接均校验协议，防止 `javascript:` 注入；页脚自定义 HTML 先剔除注释再用 DOMPurify 白名单消毒。
- **数据与密钥隔离**：VNDB `apiToken` 与 MAL `clientId` 仅在服务端代理请求头中使用，公开配置接口自动置空；相册密码与文章密码从不出现在公开配置/文章 JSON 中；匿名用户无法读取停用友链，加密相册照片与加密文章正文必须验证密码后才返回。
- **基础设施隔离**：API 容器 `no-new-privileges` 且不挂载 Docker socket，也不直接发布到公网网卡；更新能力收敛到独立 `updater` 容器，且 Git 更新使用 `--ff-only` 快进合并，避免覆盖本地修改。

## 许可

MIT
