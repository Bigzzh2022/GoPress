#!/usr/bin/env bash
# Firefly 宿主机更新代理：运行在独立容器中，唯一持有 Docker socket。
# API 只通过共享数据卷投递经过校验的同步请求；本脚本执行快进拉取、镜像更新与健康检查。
set -uo pipefail

DATA_DIR="${UPDATE_DATA_DIR:-/updates}"
WORKSPACE="${UPDATE_WORKDIR:-/workspace}"
QUEUE_DIR="${QUEUE_DIR:-${DATA_DIR}/upstream-queue}"
POLL_SECONDS="${UPDATE_POLL_SECONDS:-2}"

mkdir -p "$QUEUE_DIR/requests" "$QUEUE_DIR/tasks"

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }
now_hms() { date +%H:%M:%S; }

write_heartbeat() {
  local tmp="$QUEUE_DIR/heartbeat.json.tmp.$$"
  printf '{"updatedAt":"%s"}\n' "$(now_iso)" >"$tmp" 2>/dev/null || return 0
  mv -f "$tmp" "$QUEUE_DIR/heartbeat.json" 2>/dev/null || true
}

TASK_ID=""
CURRENT_REQUEST=""
STATUS_FILE=""
TASK_LOG=""
CURRENT_STARTED=""
FROM_COMMIT=""
TO_COMMIT=""

log_line() {
  printf '[%s] %s\n' "$(now_hms)" "$*" >>"$TASK_LOG"
}

write_status() {
  local status="$1" phase="$2" message="$3" finished="$4"
  local tmp="$STATUS_FILE.tmp.$$"
  if jq -n \
    --arg id "$TASK_ID" --arg status "$status" --arg mode "compose-agent" \
    --arg phase "$phase" --arg targetCommit "${TARGET_COMMIT:-}" \
    --arg fromCommit "$FROM_COMMIT" --arg toCommit "$TO_COMMIT" \
    --arg message "$message" --arg startedAt "$CURRENT_STARTED" --arg finishedAt "$finished" \
    '{id:$id,status:$status,mode:$mode,phase:$phase,targetCommit:$targetCommit,fromCommit:$fromCommit,toCommit:$toCommit,message:$message,startedAt:$startedAt,finishedAt:$finishedAt}' \
    >"$tmp" 2>/dev/null; then
    mv -f "$tmp" "$STATUS_FILE"
  else
    rm -f "$tmp"
  fi
}

finish_job() {
  local status="$1" phase="$2" message="$3" finished
  finished="$(now_iso)"
  write_status "$status" "$phase" "$message" "$finished"
  rm -f "$CURRENT_REQUEST"
}

fail_job() {
  local message="$1"
  log_line "失败：$message"
  finish_job "failed" "failed" "$message"
  return 1
}

valid_branch() {
  local branch="$1"
  [[ "$branch" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$ ]] || return 1
  [[ "$branch" != *".."* && "$branch" != *"//"* && "$branch" != *"@{"* ]] || return 1
  [[ "$branch" != */ && "$branch" != *. && "$branch" != *.lock ]] || return 1
  return 0
}

process_job() {
  local request_file="$1"
  TASK_ID="$(basename "$request_file" .json)"
  if [[ ! "$TASK_ID" =~ ^sync-[A-Za-z0-9-]{1,60}$ ]]; then
    rm -f "$request_file"
    return 0
  fi

  local claim="${request_file}.processing"
  mv "$request_file" "$claim" 2>/dev/null || return 0

  CURRENT_REQUEST="$claim"
  STATUS_FILE="$QUEUE_DIR/tasks/${TASK_ID}.json"
  TASK_LOG="$QUEUE_DIR/tasks/${TASK_ID}.log"
  CURRENT_STARTED="$(now_iso)"
  FROM_COMMIT=""
  TO_COMMIT=""

  local branch target
  branch="$(jq -r '.branch // "main"' "$claim" 2>/dev/null || printf 'main')"
  target="$(jq -r '.targetCommit // ""' "$claim" 2>/dev/null || true)"
  TARGET_COMMIT="$target"
  if ! valid_branch "$branch"; then
    log_line "请求分支不合法，已拒绝执行"
    fail_job "请求中的上游分支名称不合法"
    return 0
  fi

  write_status "running" "prepare" "正在准备同步上游分支 $branch" ""
  log_line "开始同步任务 $TASK_ID（仓库分支：$branch，目标提交：${target:-分支最新}）"

  local compose_file="" candidate
  for candidate in docker-compose.yml docker-compose.yaml compose.yml compose.yaml; do
    if [[ -f "$WORKSPACE/$candidate" ]]; then
      compose_file="$WORKSPACE/$candidate"
      break
    fi
  done

  if [[ -d "$WORKSPACE/.git" ]]; then
    if ! command -v git >/dev/null 2>&1; then
      fail_job "updater 容器内缺少 git"
      return 0
    fi
    if ! git -C "$WORKSPACE" diff --quiet --ignore-submodules -- || ! git -C "$WORKSPACE" diff --cached --quiet --ignore-submodules --; then
      fail_job "部署目录存在未提交的代码修改，已中止同步以保护本地改动（.env 等未跟踪文件不受影响）"
      return 0
    fi
    FROM_COMMIT="$(git -C "$WORKSPACE" rev-parse HEAD 2>/dev/null || true)"
    write_status "running" "git" "正在拉取上游 $branch 分支代码" ""
    log_line "git fetch origin $branch"
    if ! git -C "$WORKSPACE" fetch origin "$branch" >>"$TASK_LOG" 2>&1; then
      fail_job "git fetch 失败，请检查服务器到 GitHub 的网络或仓库访问权限"
      return 0
    fi
    if ! git -C "$WORKSPACE" rev-parse --verify "origin/$branch^{commit}" >/dev/null 2>&1; then
      fail_job "远端分支 origin/$branch 不存在"
      return 0
    fi

    local current_branch
    current_branch="$(git -C "$WORKSPACE" symbolic-ref --short -q HEAD 2>/dev/null || true)"
    if [[ "$current_branch" != "$branch" ]]; then
      log_line "切换到本地分支 $branch"
      if git -C "$WORKSPACE" show-ref --verify --quiet "refs/heads/$branch"; then
        if ! git -C "$WORKSPACE" checkout "$branch" >>"$TASK_LOG" 2>&1; then
          fail_job "切换到分支 $branch 失败"
          return 0
        fi
      else
        if ! git -C "$WORKSPACE" checkout -b "$branch" "origin/$branch" >>"$TASK_LOG" 2>&1; then
          fail_job "创建分支 $branch 失败"
          return 0
        fi
      fi
    fi

    write_status "running" "git" "正在快进合并 origin/$branch" ""
    if ! git -C "$WORKSPACE" merge --ff-only "origin/$branch" >>"$TASK_LOG" 2>&1; then
      fail_job "无法快进同步分支（可能存在本地分叉提交），已保留本地代码；请手动处理 Git 分叉后重试"
      return 0
    fi
    TO_COMMIT="$(git -C "$WORKSPACE" rev-parse HEAD 2>/dev/null || true)"
    log_line "代码已快进到提交 $TO_COMMIT"
  else
    log_line "工作目录不是 Git 仓库，将直接按当前 compose 配置同步预构建镜像"
  fi

  if [[ -z "$compose_file" ]]; then
    fail_job "工作目录 $WORKSPACE 中未找到 docker-compose.yml / compose.yaml"
    return 0
  fi

  # Docker socket 属于宿主机守护进程：--project-directory 必须是宿主机路径（否则相对卷/build context
  # 会解析到宿主机上不存在的 /workspace），而 -f 与 --env-file 由本容器内 CLI 读取，使用容器路径。
  # project name 与 host working dir 直接从本 updater 容器的 compose 标签读取，确保操作的是同一套服务。
  local project_name="" host_workdir="$WORKSPACE" label_workdir="" self_json
  self_json="$(docker inspect "$(hostname)" 2>/dev/null || true)"
  if [[ -n "$self_json" ]]; then
    project_name="$(printf '%s' "$self_json" | jq -r '.[0].Config.Labels["com.docker.compose.project"] // empty' 2>/dev/null || true)"
    label_workdir="$(printf '%s' "$self_json" | jq -r '.[0].Config.Labels["com.docker.compose.project.working_dir"] // empty' 2>/dev/null || true)"
    if [[ -n "$label_workdir" ]]; then
      host_workdir="$label_workdir"
    fi
  fi
  if [[ -z "$project_name" ]]; then
    project_name="${COMPOSE_PROJECT_NAME:-firefly}"
  fi

  local -a COMPOSE=(docker compose --project-name "$project_name" --project-directory "$host_workdir")
  if [[ -f "$WORKSPACE/.env" ]]; then
    COMPOSE+=(--env-file "$WORKSPACE/.env")
  fi
  COMPOSE+=(-f "$compose_file")

  write_status "running" "docker" "正在拉取 api / web 镜像" ""
  log_line "docker compose (project: $project_name, host dir: $host_workdir) pull api web"
  if "${COMPOSE[@]}" pull api web >>"$TASK_LOG" 2>&1; then
    log_line "预构建镜像拉取完成"
  else
    log_line "预构建镜像拉取失败（可能未发布或需要登录 GHCR），回退到本地源码构建"
    write_status "running" "build" "预构建镜像不可用，正在本地构建 api / web" ""
    if ! "${COMPOSE[@]}" build api web >>"$TASK_LOG" 2>&1; then
      fail_job "镜像拉取与本地构建均失败，旧容器保持运行，请查看上方构建日志"
      return 0
    fi
  fi

  write_status "running" "restart" "正在更新并重启 api / web 容器" ""
  log_line "docker compose up -d --no-deps api web"
  if ! "${COMPOSE[@]}" up -d --no-deps --remove-orphans api web >>"$TASK_LOG" 2>&1; then
    fail_job "容器更新命令执行失败，请登录服务器执行 docker compose ps 与 docker compose logs 检查"
    return 0
  fi

  # 以实际运行镜像的 revision label 作为最终提交号，比目标分支 SHA 更真实。
  local -a cids=()
  mapfile -t cids < <("${COMPOSE[@]}" ps -q api 2>/dev/null || true)
  if [[ -n "${cids[0]:-}" ]]; then
    local label_commit
    label_commit="$(docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "${cids[0]}" 2>/dev/null || true)"
    if [[ "$label_commit" =~ ^[0-9a-fA-F]{7,40}$ ]]; then
      TO_COMMIT="$label_commit"
    fi
  fi
  if [[ -z "$TO_COMMIT" ]]; then
    TO_COMMIT="$target"
  fi

  write_status "running" "health" "等待新版 API 通过健康检查" ""
  local ready=0
  for _ in $(seq 1 45); do
    if curl -fsS --max-time 3 "http://api:8080/api/v1/health" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 2
  done
  if [[ "$ready" != "1" ]]; then
    fail_job "容器已重启但健康检查超时，请登录服务器执行 docker compose logs --tail=100 api"
    return 0
  fi

  if [[ -f "$WORKSPACE/.env" ]]; then
    local tag
    tag="$(grep -E '^GOPRESS_TAG=' "$WORKSPACE/.env" 2>/dev/null | tail -n 1 | cut -d= -f2- || true)"
    if [[ -n "$tag" && "$tag" != "latest" ]]; then
      log_line "提示：.env 中 GOPRESS_TAG=$tag 为固定标签，若未指向目标提交，后续检查更新仍可能提示有新版"
    fi
  fi

  log_line "同步流程完成，实际运行版本：$TO_COMMIT"
  finish_job "success" "done" "已同步上游代码与容器镜像并通过健康检查"
  return 0
}

# updater 自身重启后恢复上次中断的排队任务（git merge --ff-only 与 compose pull/up 均可安全重入）。
for stale in "$QUEUE_DIR"/requests/*.json.processing; do
  [[ -e "$stale" ]] || continue
  mv "$stale" "${stale%.processing}" 2>/dev/null || true
done

write_heartbeat
echo "Firefly updater listening on $QUEUE_DIR (workspace: $WORKSPACE)"
while true; do
  write_heartbeat
  for req in "$QUEUE_DIR"/requests/*.json; do
    [[ -e "$req" ]] || continue
    process_job "$req" || true
    write_heartbeat
  done
  sleep "$POLL_SECONDS"
done
