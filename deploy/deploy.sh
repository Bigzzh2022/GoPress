#!/usr/bin/env bash
# Firefly 一键部署脚本（Linux + Docker Compose，IP + HTTP）
#
# 用法：
#   sudo bash deploy.sh
#   sudo FIREFLY_ADMIN_USER=admin FIREFLY_ADMIN_PASSWORD=... bash deploy.sh
#
# 可选环境变量：
#   APP_DIR=/opt/firefly         部署目录
#   PUBLIC_PORT=3000             对外端口
#   PUBLIC_IP=1.2.3.4            公网 IP（默认自动检测）
#   FIREFLY_ADMIN_USER=admin     管理员用户名
#   FIREFLY_ADMIN_PASSWORD=...   管理员密码（不传则自动生成）
#   SKIP_DOCKER_INSTALL=1        禁止自动安装 Docker
#   USE_PREBUILT=0               改为从源码本地构建（默认拉取 GHCR 预构建镜像）
set -Eeuo pipefail

REPO_URL="${REPO_URL:-https://github.com/Bigzzh2022/GoPress.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/firefly}"
PUBLIC_PORT="${PUBLIC_PORT:-3000}"
FIREFLY_ADMIN_USER="${FIREFLY_ADMIN_USER:-admin}"
FIREFLY_ADMIN_PASSWORD="${FIREFLY_ADMIN_PASSWORD:-}"
SKIP_DOCKER_INSTALL="${SKIP_DOCKER_INSTALL:-0}"
USE_PREBUILT="${USE_PREBUILT:-1}"

log() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { printf '\n部署失败：%s\n' "$*" >&2; exit 1; }
trap 'die "第 $LINENO 行执行失败：$BASH_COMMAND"' ERR

[[ ${EUID:-$(id -u)} -eq 0 ]] || die "请使用 root 运行：sudo bash $0"
[[ "$(uname -s)" == "Linux" ]] || die "仅支持 Linux 服务器"

install_packages() {
  if command -v apt-get >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq "$@"
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y "$@"
  elif command -v yum >/dev/null 2>&1; then
    yum install -y "$@"
  elif command -v apk >/dev/null 2>&1; then
    apk add --no-cache "$@"
  else
    die "未识别的包管理器，请手动安装：$*"
  fi
}

for cmd in git curl openssl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    log "安装依赖：$cmd"
    install_packages "$cmd"
  fi
done

if ! command -v docker >/dev/null 2>&1; then
  if [[ "$SKIP_DOCKER_INSTALL" == "1" ]]; then
    die "未安装 Docker，且已设置 SKIP_DOCKER_INSTALL=1"
  fi
  log "安装 Docker Engine"
  curl -fsSL https://get.docker.com | sh
fi

if ! docker info >/dev/null 2>&1; then
  log "启动 Docker 服务"
  if command -v systemctl >/dev/null 2>&1; then
    systemctl enable --now docker
  else
    service docker start
  fi
  sleep 2
  docker info >/dev/null 2>&1 || die "Docker 未能启动，请检查 systemctl status docker"
fi

if ! docker compose version >/dev/null 2>&1; then
  log "安装 Docker Compose 插件"
  if command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-plugin >/dev/null 2>&1 || true
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y docker-compose-plugin >/dev/null 2>&1 || true
  elif command -v yum >/dev/null 2>&1; then
    yum install -y docker-compose-plugin >/dev/null 2>&1 || true
  fi
fi

if ! docker compose version >/dev/null 2>&1; then
  case "$(uname -m)" in
    x86_64 | amd64) compose_arch=x86_64 ;;
    aarch64 | arm64) compose_arch=aarch64 ;;
    armv7l) compose_arch=armv7 ;;
    *) die "不支持的 CPU 架构：$(uname -m)" ;;
  esac
  log "下载 Docker Compose 插件（${compose_arch}）"
  mkdir -p /usr/local/lib/docker/cli-plugins
  curl -fsSL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-${compose_arch}" \
    -o /usr/local/lib/docker/cli-plugins/docker-compose
  chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
fi
docker compose version >/dev/null 2>&1 || die "Docker Compose 安装失败，请手动安装后重试"

PUBLIC_IP="${PUBLIC_IP:-$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)}"
if [[ -z "$PUBLIC_IP" ]]; then
  PUBLIC_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
fi
[[ -n "$PUBLIC_IP" ]] || die "无法自动检测公网 IP，请通过 PUBLIC_IP 指定"

if [[ -d "$APP_DIR/.git" ]]; then
  log "更新代码：$APP_DIR"
  git -C "$APP_DIR" fetch origin "$BRANCH" --depth 1
  git -C "$APP_DIR" checkout -B "$BRANCH" "origin/$BRANCH"
  git -C "$APP_DIR" reset --hard "origin/$BRANCH"
else
  if [[ -d "$APP_DIR" && -n "$(ls -A "$APP_DIR" 2>/dev/null)" ]]; then
    die "$APP_DIR 已存在且不是 Git 仓库，请先移走或通过 APP_DIR 指定其他目录"
  fi
  log "拉取代码到 $APP_DIR"
  mkdir -p "$(dirname "$APP_DIR")"
  git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$APP_DIR"
fi

ENV_FILE="$APP_DIR/.env"
NEW_ENV=0
if [[ -f "$ENV_FILE" ]]; then
  log "复用已有配置：$ENV_FILE"
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
  FIREFLY_ADMIN_USER="${FIREFLY_ADMIN_USER:-admin}"
  FIREFLY_ADMIN_PASSWORD="${FIREFLY_ADMIN_PASSWORD:-}"
else
  log "生成配置：$ENV_FILE"
  if [[ -z "$FIREFLY_ADMIN_PASSWORD" ]]; then
    FIREFLY_ADMIN_PASSWORD="$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 18)"
  fi
  cat >"$ENV_FILE" <<EOF
# 由 deploy/deploy.sh 生成于 $(date -Iseconds)
FIREFLY_ADMIN_USER=${FIREFLY_ADMIN_USER}
FIREFLY_ADMIN_PASSWORD=${FIREFLY_ADMIN_PASSWORD}
FIREFLY_SESSION_TTL=12h
GOPRESS_TAG=latest
EOF
  chmod 600 "$ENV_FILE"
  NEW_ENV=1
fi

cd "$APP_DIR"
COMPOSE=(docker compose --env-file "$ENV_FILE")
if [[ "$USE_PREBUILT" == "1" ]]; then
  log "拉取 GHCR 预构建镜像"
  if "${COMPOSE[@]}" pull; then
    "${COMPOSE[@]}" up -d --remove-orphans
  else
    log "镜像拉取失败，回退到本地构建（私有包需先 docker login ghcr.io）"
    "${COMPOSE[@]}" up -d --build --remove-orphans
  fi
else
  log "从源码构建并启动容器（首次构建需要几分钟）"
  "${COMPOSE[@]}" up -d --build --remove-orphans
fi

log "等待服务通过健康检查"
ready=0
for _ in $(seq 1 90); do
  if curl -fsS --max-time 3 "http://127.0.0.1:${PUBLIC_PORT}/api/v1/health" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then
  "${COMPOSE[@]}" ps || true
  "${COMPOSE[@]}" logs --tail=100 api web || true
  die "健康检查超时，请根据上方日志排查"
fi

if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "${PUBLIC_PORT}/tcp" >/dev/null 2>&1 || true
  log "已放行 ufw TCP ${PUBLIC_PORT}"
fi
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="${PUBLIC_PORT}/tcp" >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
  log "已放行 firewalld TCP ${PUBLIC_PORT}"
fi

cat <<EOF

========================================
 Firefly 部署完成
========================================
 访问地址：http://${PUBLIC_IP}:${PUBLIC_PORT}
 后台地址：http://${PUBLIC_IP}:${PUBLIC_PORT}/admin
 管理员用户名：${FIREFLY_ADMIN_USER}
 管理员密码：见 ${ENV_FILE} 中的 FIREFLY_ADMIN_PASSWORD
 查看命令：grep '^FIREFLY_ADMIN_PASSWORD=' ${ENV_FILE}

 常用命令：
   cd ${APP_DIR}
   docker compose ps
   docker compose logs -f api
   docker compose pull && docker compose up -d   # 更新到最新镜像（也可在后台「检查更新」一键同步）

 如果浏览器无法访问，请在云厂商安全组放行 TCP ${PUBLIC_PORT}。
 文章内容位于 ${APP_DIR} 的 firefly_content 卷（content/posts 目录）。
========================================

EOF

if [[ "$NEW_ENV" == "1" ]]; then
  printf '初始管理员密码：%s（请妥善保存）\n\n' "$FIREFLY_ADMIN_PASSWORD"
fi
