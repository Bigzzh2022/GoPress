# GoPress

基于 Go、React 与 MySQL 的现代全栈博客，包含 Firefly 风格的公开阅读站点与完整后台管理。

公开站点采用 React 19 + Vite 实现，视觉与信息架构移植自 [Firefly](https://github.com/CuteLeaf/Firefly) 主题：横幅壁纸、玻璃拟态导航栏、个人资料侧栏、卡片式文章列表、归档时间线、分类/标签/搜索与文章目录。后端保持轻量的 REST API，前端只依赖接口契约。

## 技术栈

- **后端**：Go 1.23+、Gin、GORM、JWT、goldmark、bluemonday
- **前端**：React 19、Vite 6、TypeScript、Tailwind CSS、Ant Design 5
- **状态与编辑器**：Zustand、TanStack Query、Vditor、react-markdown、highlight.js
- **公开站点主题**：Firefly 配置与样式移植（`web/src/config/firefly.ts`、`web/src/styles/firefly.css`）
- **基础设施**：MySQL 8.0、Redis 7、Docker Compose、Nginx

## 功能

- **公开站点**
  - 首页壁纸横幅、轮播、打字机副标题、滚动提示
  - 玻璃拟态导航栏、下拉菜单、移动端抽屉、站内搜索浮层
  - 亮色 / 暗色 / 跟随系统三种模式
  - 个人资料、公告、分类、标签、站点统计、站点信息侧栏
  - 列表 / 网格文章卡片、分页、分类快捷导航
  - 文章详情：横幅元信息、Markdown 正文、代码高亮、目录、版权声明、上一篇/下一篇、相关文章、评论
  - 归档时间线、分类页、标签云与 Top 10、搜索页与关键词高亮、关于页
- **后台管理**
  - 仪表盘、文章草稿/发布/定时发布、批量操作与回收站
  - 分类标签管理、评论管理、媒体库、站点设置与密码修改
  - Vditor Markdown 编辑，goldmark 服务端渲染与白名单过滤
  - 「检查更新」对比 GitHub 分支最新提交
- **基础设施**
  - JWT 短期访问令牌、HttpOnly 刷新 Cookie、Redis 会话轮换与注销
  - Redis 公开内容缓存与写入失效，缓存不可用时回源 MySQL
  - 登录、刷新与公开接口按客户端 IP 分级限流
  - GitHub Actions 自动测试并推送 GHCR 镜像

## 目录结构

```text
cmd/
  server/                 API 服务入口
  seed/                   数据库迁移与初始化（管理员、演示内容）
internal/
  config/                 环境变量与校验
  http/                   路由、中间件、响应封装
  modules/                posts / taxonomy / comments / settings / ...
  platform/               数据库、缓存、Markdown、文本工具
migrations/               SQL 迁移文件
deploy/
  backend.Dockerfile      Go 多阶段构建
  frontend.Dockerfile     Vite 构建 + Nginx 运行
  nginx.conf              SPA、API 代理与安全响应头
web/
  src/config/firefly.ts   Firefly 主题配置（站点、导航、侧栏、横幅）
  src/components/firefly/ 公开站点组件
  src/pages/public/       首页、文章、归档、分类、标签、搜索、关于
  src/styles/firefly.css  Firefly 主题样式与响应式
  src/pages/admin/        后台管理页面
```

## 快速启动

### 一键部署脚本（Linux + IP + HTTP）

适用于全新或已安装 Docker 的 Linux 服务器。脚本会检测并安装依赖、生成 `.env`、拉取 GHCR 预构建镜像（失败时回退本地构建）、启动服务并等待健康检查：

```bash
curl -fsSLO https://raw.githubusercontent.com/Bigzzh2022/GoPress/main/deploy/deploy.sh
sudo bash deploy.sh
```

默认行为：

- 部署目录：`/opt/gopress`
- 默认拉取 `ghcr.io/bigzzh2022/gopress-api` 与 `gopress-web` 镜像；`USE_PREBUILT=0` 可改为本地构建
- 访问地址：`http://服务器公网IP:3000`
- `SEED_DEMO=false`，不写入演示文章
- 自动生成数据库密码、`JWT_SECRET` 与管理员密码，写入 `/opt/gopress/.env`（权限 `600`）
- 自动放行本机 `ufw` / `firewalld` 的 3000 端口

可通过环境变量覆盖：

```bash
sudo APP_DIR=/srv/gopress PUBLIC_PORT=3000 ADMIN_EMAIL=you@example.com bash deploy.sh
```

脚本可重复执行：已有 `.env` 不会被覆盖，代码会以 `git pull --ff-only` 更新后重建容器。若服务器位于云厂商安全组后，还需在控制台放行对应 TCP 端口。

### Docker Compose（推荐）

```bash
cp .env.example .env
# 必须先把 .env 中的占位值替换为真实密钥，否则 API 会拒绝启动
openssl rand -hex 32   # 生成 JWT_SECRET
docker compose up --build -d
```

- 博客首页：<http://localhost:3000>
- 后台管理：<http://localhost:3000/admin>
- API 健康检查：<http://127.0.0.1:8080/api/v1/health>（仅绑定本机回环）

首次启动会执行迁移和幂等初始化。管理员账号由 `.env` 中的 `ADMIN_EMAIL` 与 `ADMIN_PASSWORD` 决定：密码至少 12 位且需混合三类字符，仓库中发布过的默认密码会被拒绝。`SEED_DEMO=true` 时写入演示文章。

完整的部署、升级、备份与排错步骤见下方[部署](#部署)。

### 本地开发

准备 MySQL 8.0 和 Redis，并创建 `gopress` 数据库，然后：

```bash
cp .env.example .env
set -a
source .env
set +a
go run ./cmd/seed
go run ./cmd/server

# 另一个终端
npm --prefix web install
npm --prefix web run dev
```

Vite 开发地址为 <http://localhost:5173>，已将 `/api` 与 `/uploads` 代理到 `http://localhost:8080`。

## 部署

### 部署架构

```text
浏览器
  │  :3000
  ▼
web 容器（Nginx）
  ├── /             → React SPA（try_files → /index.html）
  ├── /assets/      → 带哈希的静态资源，长期缓存
  ├── /vditor/      → 自托管编辑器资源
  ├── /api/         → 反向代理到 api:8080
  └── /uploads/     → 反向代理到 api:8080
        │
        ▼
api 容器（Go，仅绑定 127.0.0.1:8080）
  ├── MySQL 8.0（内网，数据卷 mysql_data）
  └── Redis 7（内网，数据卷 redis_data）
```

- 只有 `web` 对外暴露端口，`api` 只发布到宿主机回环地址，避免绕过 Nginx 的请求体限制与安全响应头。
- `api` 启动时先执行 `seed`（迁移 + 幂等初始化），再启动 HTTP 服务。
- MySQL 与 Redis 不对外暴露端口，数据保存在命名卷中。

### 方式一：Docker Compose 构建并部署

#### 1. 前置条件

- Docker Engine 24+ 与 Docker Compose v2（`docker compose version`）
- 建议 2 核 4 GB 内存以上；首次构建需要拉取 Go、Node、Nginx 基础镜像
- 宿主机 3000 端口可用；8080 端口仅需本机可访问
- 可选：域名与 HTTPS 证书（通过宿主机 Nginx/Caddy 或云负载均衡终止 TLS）

#### 2. 获取代码并配置环境变量

```bash
git clone https://github.com/Bigzzh2022/GoPress.git
cd GoPress
cp .env.example .env
```

生成强随机密钥：

```bash
openssl rand -hex 32      # JWT_SECRET
openssl rand -base64 24   # MYSQL_ROOT_PASSWORD / MYSQL_PASSWORD / ADMIN_PASSWORD
```

编辑 `.env`，至少确认以下配置：

| 变量 | 是否必填 | 说明 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | 是 | MySQL root 密码，Compose 启动时强制校验 |
| `MYSQL_PASSWORD` | 是 | 应用数据库用户密码 |
| `JWT_SECRET` | 是 | 至少 32 字符，不能使用仓库中出现过的值 |
| `ADMIN_PASSWORD` | 是 | 首次初始化管理员；至少 12 位，包含小写/大写/数字/符号中的三类 |
| `ADMIN_EMAIL` | 是 | 管理员登录邮箱 |
| `CORS_ORIGINS` | 建议 | 浏览器访问站点的完整来源，如 `https://blog.example.com`；多个用逗号分隔 |
| `COOKIE_SECURE` | 按需 | 仅在 HTTPS 下设为 `true` |
| `TRUSTED_PROXIES` | 建议 | 允许提供 `X-Forwarded-For` 的反代网段，Compose 默认 `172.16.0.0/12` |
| `SEED_DEMO` | 建议 | 生产环境设为 `false`，避免写入演示文章 |
| `REDIS_PASSWORD` | 按需 | **使用内置 Redis 时必须留空**，该服务未配置 `requirepass` |
| `UPLOAD_MAX_MB` | 按需 | 单文件上传上限，默认 64，最大 1024；Nginx 放行 1024m 上限，API 按该值精确校验 |
| `GOPRESS_TAG` | 按需 | 镜像标签，默认 `latest`，可固定为 `sha-xxxxxxx` |

> 修改 `ADMIN_PASSWORD` 只影响首次创建管理员。管理员已存在时 `seed` 不会覆盖密码，后续请在后台「个人资料」中修改。

#### 3. 校验 Compose 配置

```bash
docker compose config
```

如果缺少必填变量，该命令会直接报错并指出变量名，先修正再启动。

#### 4. 构建并启动

```bash
docker compose up --build -d
```

首次启动顺序：

1. `mysql` 初始化数据库与用户，健康检查通过
2. `redis` 启动并通过健康检查
3. `api` 执行迁移（`migrations/`）与幂等初始化，然后监听 8080
4. `web` 等待 API 健康后启动 Nginx

查看状态与日志：

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f web
```

健康检查：

```bash
curl http://127.0.0.1:8080/api/v1/health
curl -I http://localhost:3000
```

预期 API 返回：

```json
{"data":{"status":"ok"}}
```

#### 5. 日常运维命令

```bash
docker compose stop            # 停止，保留容器与数据
docker compose start           # 再次启动
docker compose restart api     # 仅重启 API
docker compose down            # 删除容器与网络，保留命名卷
docker compose down -v         # 危险：同时删除数据库、Redis 与上传文件
docker compose logs --tail=200 api
```

更新代码或镜像后，`api` 会重新执行迁移与 `seed`；两者都是幂等的，不会清空已有内容。

生产环境还建议固定基础镜像 digest。`deploy/*.Dockerfile` 支持通过 `GO_IMAGE`、`RUNTIME_IMAGE`、`NODE_IMAGE`、`NGINX_IMAGE` 构建参数覆盖默认镜像，例如：

```bash
docker compose build \
  --build-arg GO_IMAGE=golang:1.25-alpine@sha256:... \
  --build-arg NODE_IMAGE=node:24-alpine@sha256:...
```

#### 6. 接入域名与 HTTPS

Compose 默认把 `web` 映射到宿主机 `3000` 端口。生产环境建议让宿主机 Nginx/Caddy 终止 TLS，再把请求转发到本机：

```yaml
# docker-compose.yml
services:
  web:
    ports:
      - "127.0.0.1:3000:80"
```

宿主机反向代理示例：

```nginx
server {
    listen 443 ssl http2;
    server_name blog.example.com;

    ssl_certificate     /etc/letsencrypt/live/blog.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/blog.example.com/privkey.pem;

    client_max_body_size 1024m; # 与 API 允许的最大 UPLOAD_MAX_MB 对齐

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

随后更新 `.env`：

```dotenv
CORS_ORIGINS=https://blog.example.com
COOKIE_SECURE=true
```

并重启：

```bash
docker compose up -d
```

证书可使用 certbot 申请与自动续期。`web` 容器内的 Nginx 会继续向 `api` 传递转发头，`TRUSTED_PROXIES` 默认覆盖 Docker 网桥网段。

#### 7. 升级

**源码构建方式：**

```bash
git pull
docker compose up --build -d
docker image prune -f
```

**使用预构建镜像：**

```bash
docker compose pull
docker compose up -d
```

建议在生产环境固定镜像版本，而不是始终跟随 `latest`：

```bash
# .env
GOPRESS_TAG=sha-1a2b3c4
```

#### 8. 回滚

- 预构建镜像：把 `GOPRESS_TAG` 改回上一个 `sha-xxxxxxx`，执行 `docker compose up -d`
- 源码构建：`git checkout <上一个提交>`，执行 `docker compose up --build -d`

数据库迁移只向前执行。若新版本包含不兼容迁移，回滚代码前请先用备份恢复数据库。

#### 9. 备份与恢复

**备份数据库：**

```bash
docker compose exec -T mysql sh -c \
  'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers "$MYSQL_DATABASE"' \
  > gopress-$(date +%F).sql
```

**恢复数据库：**

```bash
docker compose exec -T mysql sh -c \
  'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < gopress-2026-01-01.sql
```

**备份上传文件：**

```bash
docker volume ls | grep uploads          # 确认实际卷名，通常为 <项目名>_uploads_data
docker run --rm \
  -v gopress_uploads_data:/data:ro \
  -v "$PWD":/backup \
  alpine tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

恢复时把压缩包解压回同一个命名卷即可。数据库与上传目录应一起备份、一起恢复，避免文章引用的图片丢失。

#### 10. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| `set JWT_SECRET in .env` / `set ADMIN_PASSWORD in .env` | 必填变量缺失，按提示补齐 `.env` |
| `ADMIN_PASSWORD` 被拒绝 | 少于 12 位、字符类别不足，或使用了仓库中出现过的默认值 |
| `web` 返回 502 | `api` 尚未健康。执行 `docker compose logs api`，确认 MySQL 连接与迁移是否成功 |
| 登录后刷新失效 | `CORS_ORIGINS` 与实际访问来源不一致，或 HTTPS 下未设置 `COOKIE_SECURE=true` |
| 上传大文件失败 | API 会按 `UPLOAD_MAX_MB` 精确校验；若使用外部 Nginx 反代，确保 `client_max_body_size` 不小于该值 |
| Redis 报 `NOAUTH` | 使用内置 Redis 时把 `REDIS_PASSWORD` 留空 |
| 3000 端口被占用 | 修改 `docker-compose.yml` 中 `web.ports` 的宿主机端口 |
| 管理员密码忘记 | 后台无法登录时，可在数据库中重置，或清空 `users` 表后重新 `seed`（会丢失管理员关联数据，务必先备份） |

### 方式二：GHCR 预构建镜像

`publish.yml` 会在合并到 `main` 后推送两个镜像：

- `ghcr.io/<owner>/gopress-api`
- `ghcr.io/<owner>/gopress-web`

标签为 `latest` 和 `sha-xxxxxxx`。

```bash
# 包为私有时先登录（需要 read:packages 权限）
echo "$CR_PAT" | docker login ghcr.io -u <github-user> --password-stdin

cp .env.example .env
# 填写 .env 中的必填变量
docker compose pull
docker compose up -d
```

服务器上不需要 Go、Node 或源码构建工具链，只需要 Docker Compose 与 `.env`。

### 方式三：裸机部署（二进制 + Nginx）

适合已有 MySQL/Redis 或不便使用 Docker 的环境。

#### 1. 安装依赖

- Go 1.23+（Docker 镜像使用 1.25）
- Node.js 24（CI 使用 Node 24）
- MySQL 8.0（`utf8mb4` / `utf8mb4_unicode_ci`）
- Redis 7（可选但强烈建议，用于会话、限流与公开内容缓存）
- Nginx 1.24+

#### 2. 初始化数据库

```sql
CREATE DATABASE gopress CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'gopress'@'127.0.0.1' IDENTIFIED BY '替换为强密码';
GRANT ALL PRIVILEGES ON gopress.* TO 'gopress'@'127.0.0.1';
FLUSH PRIVILEGES;
```

#### 3. 配置环境变量

```bash
cp .env.example .env
```

非 Docker 环境下重点设置：

```dotenv
MYSQL_DSN="gopress:密码@tcp(127.0.0.1:3306)/gopress?charset=utf8mb4&parseTime=True&loc=Local"
REDIS_ADDR=127.0.0.1:6379
JWT_SECRET=<openssl rand -hex 32>
CORS_ORIGINS=https://blog.example.com
COOKIE_SECURE=true
UPLOAD_DIR=/opt/gopress/uploads
UPLOAD_MAX_MB=64
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<至少 12 位、三类字符>
SEED_DEMO=false
```

#### 4. 构建

```bash
set -a
source .env
set +a

npm --prefix web ci   # 首次构建或依赖变更后执行
make build
```

`make build` 会：

- 使用 `-ldflags` 注入版本、提交与构建时间，生成 `server` 与 `seed`
- 执行前端类型检查与生产构建，输出 `web/dist`

如需单独构建：

```bash
go build -trimpath -ldflags="-s -w" -o server ./cmd/server
go build -trimpath -ldflags="-s -w" -o seed ./cmd/seed
npm --prefix web ci
npm --prefix web run build
```

#### 5. 初始化并启动

```bash
./seed      # 迁移 + 管理员 + 可选演示内容，可重复执行
./server
```

#### 6. systemd 示例

```ini
# /etc/systemd/system/gopress.service
[Unit]
Description=GoPress API
After=network-online.target mysql.service redis-server.service
Wants=network-online.target

[Service]
Type=simple
User=gopress
Group=gopress
WorkingDirectory=/opt/gopress
EnvironmentFile=/opt/gopress/.env
ExecStart=/opt/gopress/server
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/gopress/uploads

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now gopress
sudo journalctl -u gopress -f
```

#### 7. Nginx 反向代理

```nginx
server {
    listen 80;
    server_name blog.example.com;

    root /opt/gopress/web/dist;
    index index.html;
    client_max_body_size 1024m; # 与 API 允许的最大 UPLOAD_MAX_MB 对齐

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 5s;
        proxy_read_timeout 30s;
    }

    location /uploads/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # React SPA：未知路径交给前端路由
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

仓库中的 `deploy/nginx.conf` 还包含 CSP、`nosniff`、`Permissions-Policy` 以及静态资源缓存策略，裸机部署时可直接复用并按域名调整。

启用 HTTPS 后：

1. 将 `COOKIE_SECURE` 设为 `true`
2. 把 `CORS_ORIGINS` 改为 `https://你的域名`
3. 重启 API
4. 反向代理传入 `X-Forwarded-Proto`（上面的配置已包含）

### 环境变量完整说明

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | 无 | Compose 中 MySQL root 密码，必填 |
| `MYSQL_DATABASE` | `gopress` | 数据库名 |
| `MYSQL_USER` | `gopress` | 应用数据库用户 |
| `MYSQL_PASSWORD` | 无 | 应用数据库密码，必填 |
| `MYSQL_DSN` | 本地 `gopress` DSN | 非 Docker 环境的完整 DSN；不设置时使用本地默认值 |
| `REDIS_ADDR` | `127.0.0.1:6379` | Redis 地址 |
| `REDIS_PASSWORD` | 空 | Redis 密码；内置 Redis 必须为空 |
| `REDIS_DB` | `0` | Redis 逻辑库 |
| `PORT` | `8080` | API 监听端口 |
| `JWT_SECRET` | 无 | 至少 32 字符，必填且不能使用已知默认值 |
| `ACCESS_TOKEN_TTL` | `15m` | 访问令牌有效期 |
| `REFRESH_TOKEN_TTL` | `168h` | 刷新令牌有效期 |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173` | 允许的来源白名单，逗号分隔；Compose 默认仅 `http://localhost:3000`；`*` 时不会同时允许凭据 |
| `TRUSTED_PROXIES` | 空 | 允许提供 `X-Forwarded-For` 的 CIDR，逗号分隔 |
| `COOKIE_SECURE` | `false` | 仅在 HTTPS 下设为 `true` |
| `UPLOAD_DIR` | `./uploads` | 上传目录；Docker 中为 `/app/uploads` |
| `UPLOAD_MAX_MB` | `64` | 单文件上传上限，允许 1–1024 |
| `ADMIN_NAME` | `GoPress Admin` | 首次创建的管理员名称 |
| `ADMIN_EMAIL` | `admin@gopress.dev` | 管理员邮箱 |
| `ADMIN_PASSWORD` | 无 | 首次初始化管理员时必填，至少 12 位且三类字符 |
| `SEED_DEMO` | `false` | 是否写入演示分类、标签与文章；Compose 默认 `true`，生产环境请改为 `false` |
| `GITHUB_REPO` | `Bigzzh2022/GoPress` | 后台「检查更新」对比的仓库 |
| `GITHUB_BRANCH` | `main` | 对比分支 |
| `GITHUB_TOKEN` | 空 | 可选只读令牌，提高 GitHub API 限额或访问私有仓库 |
| `GOPRESS_TAG` | `latest` | Compose 使用的镜像标签 |

## CI/CD

工作流位于 `.github/workflows/`：

- `ci.yml`
  - 触发：推送到 `main`、任意 Pull Request
  - 后端：`go vet ./...`、`go test ./...`
  - 前端：`npm ci`、`npx tsc --noEmit`、`npm test -- --run`、`npm run build`
- `publish.yml`
  - 触发：推送到 `main`、手动 `workflow_dispatch`
  - 构建并推送 `ghcr.io/<owner>/gopress-api` 与 `ghcr.io/<owner>/gopress-web`
  - 标签：`latest` 与 `sha-xxxxxxx`

推荐发布流程：

```text
feature 分支 → 提交 PR → CI 通过 → 合并到 main → publish 构建镜像 → 服务器 docker compose pull
```

服务器更新：

```bash
docker compose pull
docker compose up -d
```

如需固定到某个提交，在 `.env` 中设置 `GOPRESS_TAG=sha-xxxxxxx`。GHCR 包默认私有，服务器拉取前需执行 `docker login ghcr.io`，或在 GitHub 包设置中改为公开。

## 数据与安全

Markdown 原文是唯一内容源。后端禁用原始 HTML 并使用白名单过滤，前台不启用 `rehype-raw`。数据库迁移位于 `migrations/`，容器数据保存在 `mysql_data`、`redis_data` 与 `uploads_data` 命名卷中。

安全设计要点：

- 访问令牌只保存在内存，刷新令牌以哈希形式存 Redis 并每次轮换；注销会把当前访问令牌加入吊销名单
- 登录、刷新与公开接口按客户端 IP 分级限流，Redis 故障时回退到进程内计数而非放行
- 请求体限制 2 MiB，Markdown 预览正文限制 256 KiB
- Nginx 下发 CSP、`nosniff`、`Permissions-Policy`，并关闭版本号回显
- Vditor 运行时资源自行托管在 `/vditor`，后台不再从第三方 CDN 加载脚本
- 公开接口不返回作者邮箱，避免批量抓取
- 容器启用 `no-new-privileges`，API 以非 root 用户运行

## 常用命令

```bash
make test          # 后端测试与前端测试
make build         # 后端编译与前端生产构建
make dev-api       # 本地启动 API
make dev-web       # 本地启动 Vite
make seed          # 执行迁移与初始化
make docker-up     # 构建并启动完整环境
make docker-logs   # 查看容器日志
make docker-down   # 停止环境（保留数据卷）
```

## Firefly 主题定制

- 站点、导航、个人资料、公告、侧边栏组件与横幅配置：`web/src/config/firefly.ts`
- 主题样式与响应式：`web/src/styles/firefly.css`
- 公开站点组件：`web/src/components/firefly/`
- 页面：`web/src/pages/public/`
- 壁纸、头像与 Logo：`web/public/firefly/`

修改横幅文案、导航菜单或侧栏组件顺序只需编辑配置文件；替换壁纸时把图片放入 `web/public/firefly/wallpaper/` 或 `mobile/`，并同步更新配置中的路径。

## 公开接口

| 端点 | 用途 |
| --- | --- |
| `GET /api/v1/posts` | 文章列表，支持 `page`、`page_size`、`keyword`、`category`、`tag` |
| `GET /api/v1/posts/:slug` | 文章详情 |
| `GET /api/v1/posts/:slug/related` | 相关文章 |
| `GET /api/v1/posts/:slug/comments` | 评论列表 |
| `POST /api/v1/posts/:slug/comments` | 发表评论 |
| `GET /api/v1/categories` | 分类与文章数 |
| `GET /api/v1/tags` | 标签与文章数 |
| `GET /api/v1/archives` | 按年份分组的归档 |
| `GET /api/v1/settings` | 站点设置 |
| `GET /api/v1/profile` | 公开作者资料 |
| `GET /api/v1/health` | 健康检查 |
