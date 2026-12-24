# Firefly

一个以 Markdown 为内容源的博客系统：Go 后端负责渲染、搜索与配置，React 前端实现 Firefly 主题的博客与后台管理。

旧版 GoPress（GORM + MySQL + Redis）已被本架构取代；当前 `main` 分支即为 Firefly 版本。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端语言 | Go 1.25（module `firefly`） |
| Web 框架 | Gin |
| 数据库 | SQLite（`modernc.org/sqlite`，纯 Go 无 cgo 依赖） |
| 搜索 | Bleve + gojieba 中文分词 |
| Markdown | goldmark + Chroma 代码高亮 |
| 日志 | `log/slog` JSON 结构化日志（含 request id） |
| 前端 | React 19 + TypeScript + Vite |
| 路由 | React Router 7（Data Mode，`createBrowserRouter` + loader） |
| 样式 | Tailwind CSS 4 + Firefly 主题样式 |
| 数据请求 | axios + Zod 校验 + TanStack Query |
| 后台 UI | Ant Design 5 |
| 状态 | Zustand |

## 功能

- **内容**：Markdown + frontmatter，文件即文章，支持置顶、草稿、加密、定时发布
- **阅读体验**：文章目录、代码高亮与一键复制、KaTeX 公式、上一篇/下一篇、相关推荐
- **检索**：Bleve 全文索引 + 中文分词，支持搜索浮层与搜索结果分页
- **聚合**：分类、标签、归档按 frontmatter 自动聚合，无需单独维护
- **动态 / 友链 / 相册 / 音乐**：均可在后台配置
- **评论**：第三方提供方（Waline / Twikoo / Giscus / Disqus），后端只保存配置
- **后台**：文章编辑（Vditor）、媒体库、站点设置（26 个配置模块）、站点构建控制台（SSE 实时日志）
- **安全**：Argon2id 密码、会话令牌 + `X-CSRF-Token` 双提交、登录限流、上传类型与大小限制、媒体引用检测

## 目录结构

```
.
├── server/                 # Firefly Go 后端（独立 module）
│   ├── cmd/firefly-api/    # 入口
│   ├── internal/
│   │   ├── api/            # 路由与 handler
│   │   ├── config/         # config.yaml + FIREFLY_* 环境变量
│   │   ├── content/        # Markdown 加载、渲染、slug、回收站
│   │   ├── middleware/     # 认证、CSRF、CORS、日志、限流
│   │   ├── search/         # Bleve 索引
│   │   └── store/          # SQLite 与迁移
│   ├── content/posts/      # 文章目录（可挂载卷）
│   └── Dockerfile
├── web/                    # React 前端（公开站点 + 后台）
│   └── src/
│       ├── app/            # 路由与查询客户端
│       ├── lib/            # axios + Zod 数据层
│       ├── pages/public/   # 博客页面
│       └── pages/admin/    # 后台页面
├── deploy/                 # 部署脚本、nginx、前端镜像
├── docker-compose.yml
└── .github/workflows/      # CI 与镜像发布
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

访问 `http://<服务器IP>:3000`，后台位于 `/admin`。

### 一键部署脚本

```bash
sudo bash deploy/deploy.sh
```

脚本会安装 Docker、拉取代码、生成 `.env`（自动生成管理员密码）、启动容器并做健康检查。支持的环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_DIR` | `/opt/firefly` | 部署目录 |
| `PUBLIC_PORT` | `3000` | 对外端口 |
| `PUBLIC_IP` | 自动检测 | 公网 IP |
| `FIREFLY_ADMIN_USER` | `admin` | 管理员用户名 |
| `FIREFLY_ADMIN_PASSWORD` | 自动生成 | 管理员密码 |
| `USE_PREBUILT` | `1` | `0` 则本地构建镜像 |

### 本地开发

后端（默认监听 `:8080`）：

```bash
cd server
FIREFLY_ADMIN_PASSWORD=dev-password go run ./cmd/firefly-api
```

前端（默认 `:5173`，`/api` 与 `/uploads` 代理到 `:8080`）：

```bash
cd web
npm ci
npm run dev
```

本地开发时后端默认允许 `http://localhost:3000` 与 `http://127.0.0.1:3000` 跨域；如需从 `5173` 直连 API，设置：

```bash
FIREFLY_ALLOWED_ORIGINS=http://localhost:5173 go run ./cmd/firefly-api
```

## 环境变量

后端所有配置都可用 `FIREFLY_` 前缀覆盖（也可写 `server/config.yaml`）。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `FIREFLY_ADDR` | `:8080` | 监听地址 |
| `FIREFLY_DATA_DIR` | `data` | SQLite 与搜索索引目录 |
| `FIREFLY_CONTENT_DIR` | `content/posts` | Markdown 文章目录 |
| `FIREFLY_UPLOADS_DIR` | `uploads` | 媒体文件目录 |
| `FIREFLY_ADMIN_USER` | `admin` | 管理员用户名 |
| `FIREFLY_ADMIN_PASSWORD` | `admin123` | **生产环境必须修改** |
| `FIREFLY_SESSION_TTL` | `12h` | 会话有效期 |
| `FIREFLY_ALLOWED_ORIGINS` | `http://localhost:3000,...` | CORS 白名单（逗号分隔） |
| `FIREFLY_BASE_URL` | 空 | 站点绝对地址，用于生成 RSS / OG 链接 |

Compose 部署还需要：

| 变量 | 说明 |
| --- | --- |
| `FIREFLY_ADMIN_PASSWORD` | 必填，管理员密码 |
| `GOPRESS_TAG` | 镜像标签，默认 `latest` |

## 内容与 frontmatter

文章放在 `server/content/posts/*.md`（容器内 `/app/content/posts`），**文件名即 slug**，也可在 frontmatter 或后台改 slug。

```markdown
---
title: 欢迎使用 Firefly
published: 2025-01-15T00:00:00Z
updated: 2025-01-15T00:00:00Z
description: 列表页与 SEO 使用的摘要
image: /uploads/cover.png
category: 公告
tags:
  - Firefly
  - 入门
pinned: true
draft: false
lang: zh-CN
password: ""        # 非空则文章加密
comment: true       # 覆盖全局评论开关
---

正文使用标准 Markdown，支持代码块、表格、脚注与 KaTeX 公式。
```

删除文章会移动到 `content/trash`，可在后台回收站恢复。

## 部署

### 方式一：GHCR 预构建镜像

`main` 分支每次推送都会由 `publish.yml` 构建并推送：

- `ghcr.io/bigzzh2022/gopress-api:latest`
- `ghcr.io/bigzzh2022/gopress-web:latest`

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
cd server && go build -o /usr/local/bin/firefly-api ./cmd/firefly-api
cd ../web && npm ci && npm run build   # 产物在 web/dist
```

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

Nginx 关键片段（静态站点 + 反向代理 + SSE）：

```nginx
root /opt/firefly/dist;
location /api/ { proxy_pass http://127.0.0.1:8080; }
location /uploads/ { proxy_pass http://127.0.0.1:8080; }
location ~ ^/api/v1/admin/site/build/[^/]+/logs {
    proxy_pass http://127.0.0.1:8080;
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
location / { try_files $uri $uri/ /index.html; }
```

## CI/CD

| 工作流 | 触发 | 内容 |
| --- | --- | --- |
| `ci.yml` | push / PR | `server/` 下 `go vet` + `go test`；`web/` 下 `tsc` + `vitest` + `build` |
| `publish.yml` | push `main` | 构建 `gopress-api`（`server/Dockerfile`）与 `gopress-web`（`deploy/frontend.Dockerfile`）并推送 GHCR |

本地等价命令：

```bash
cd server && go vet ./... && go test ./...
cd web && npx tsc --noEmit && npm test -- --run && npm run build
```

## 数据与备份

容器使用三个命名卷：

| 卷 | 容器路径 | 内容 |
| --- | --- | --- |
| `firefly_data` | `/app/data` | `firefly.db`（SQLite）与 Bleve 索引 |
| `firefly_content` | `/app/content` | 文章与回收站 |
| `firefly_uploads` | `/app/uploads` | 上传的媒体文件 |

备份：

```bash
docker run --rm -v firefly_data:/data -v firefly_content:/content \
  -v "$PWD":/backup alpine tar czf /backup/firefly-$(date +%F).tar.gz -C / data content
```

文章本身是纯 Markdown，直接备份 `content/` 即可迁移。

> 从旧 GoPress（MySQL）升级时，SQLite 不会自动继承 MySQL 中的文章；需要把旧数据导出为 Markdown 后再放入 `content/posts/`。

## 常用命令

```bash
docker compose ps                     # 容器状态
docker compose logs -f api            # 后端日志
docker compose pull && docker compose up -d   # 更新镜像
curl -s localhost:3000/api/v1/health  # 健康检查
```

后台「站点构建」会重新扫描 Markdown 并重建搜索索引，日志通过 SSE 实时输出。

## 接口概览

统一前缀 `/api/v1`，响应格式 `{ "code": 0, "message": "ok", "data": ... }`，错误码 10001–10009。

| 分类 | 示例 |
| --- | --- |
| 公开 | `GET /posts`、`GET /posts/:slug`、`GET /categories`、`GET /tags`、`GET /search`、`GET /public/post-meta`（归档聚合）、`GET /public/configs`、`GET /health` |
| 认证 | `POST /auth/login`、`GET /auth/session`、`POST /auth/logout` |
| 后台 | `GET/POST /admin/posts`、`PATCH /admin/posts/:slug`、`GET /admin/media`、`PUT /admin/configs/:key`、`GET /admin/site/status`、`POST /admin/site/build` |

管理接口需要 `Authorization: Bearer <token>`，写操作还需 `X-CSRF-Token`。

## 许可

MIT
