package api

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

const (
	syncTaskTimeout   = 30 * time.Minute
	syncStaleAfter    = 45 * time.Minute
	agentHeartbeatTTL = 20 * time.Second
	maxLogBytes       = 256 << 10
)

var taskIDPattern = regexp.MustCompile(`^sync-[A-Za-z0-9-]{1,60}$`)

var (
	errSyncRunning     = errors.New("已有同步任务正在进行")
	errSyncUnsupported = errors.New("当前部署环境不支持自动同步")
)

type syncCapability struct {
	Supported     bool   `json:"supported"`
	Mode          string `json:"mode"` // compose-agent / command / unavailable
	AgentOnline   bool   `json:"agentOnline"`
	Reason        string `json:"reason"`
	ManualCommand string `json:"manualCommand"`
}

type syncTaskDTO struct {
	ID           string   `json:"id"`
	Status       string   `json:"status"` // queued / running / success / failed
	Mode         string   `json:"mode"`
	Phase        string   `json:"phase"`
	TargetCommit string   `json:"targetCommit"`
	FromCommit   string   `json:"fromCommit"`
	ToCommit     string   `json:"toCommit"`
	Message      string   `json:"message"`
	Logs         []string `json:"logs"`
	StartedAt    string   `json:"startedAt"`
	FinishedAt   *string  `json:"finishedAt"`
}

// 与 deploy/updater.sh 写入的 JSON 文件一一对应（不含日志正文，日志在独立 .log 文件中）。
type taskDiskStatus struct {
	ID           string `json:"id"`
	Status       string `json:"status"`
	Mode         string `json:"mode"`
	Phase        string `json:"phase"`
	TargetCommit string `json:"targetCommit"`
	FromCommit   string `json:"fromCommit"`
	ToCommit     string `json:"toCommit"`
	Message      string `json:"message"`
	StartedAt    string `json:"startedAt"`
	FinishedAt   string `json:"finishedAt"`
}

type commandRunner func(ctx context.Context, dir, command string, extraEnv []string, onLine func(string)) error

type updateManager struct {
	s   *Server
	now func() time.Time
	run commandRunner

	mu   sync.Mutex // 串行化启动与运行状态判定
	ioMu sync.Mutex // 串行化状态文件与命令日志写入
}

func newUpdateManager(s *Server) *updateManager {
	m := &updateManager{s: s, now: time.Now, run: runShellCommand}
	_ = os.MkdirAll(m.requestsDir(), 0o755)
	_ = os.MkdirAll(m.tasksDir(), 0o755)
	// command 模式在当前进程内执行，API 重启后旧进程无法继续回报状态，明确标记为中断。
	finished := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.db.DB.Exec(
		`UPDATE sync_runs SET status = 'failed', phase = 'interrupted', message = ?, finished_at = ?
		 WHERE status IN ('queued', 'running') AND mode = 'command'`,
		"API 服务重启导致同步进程中断，请确认部署状态后重新发起", finished,
	)
	return m
}

func (m *updateManager) queueDir() string    { return filepath.Join(m.s.cfg.DataDir, "upstream-queue") }
func (m *updateManager) requestsDir() string { return filepath.Join(m.queueDir(), "requests") }
func (m *updateManager) tasksDir() string    { return filepath.Join(m.queueDir(), "tasks") }
func (m *updateManager) heartbeatPath() string {
	return filepath.Join(m.queueDir(), "heartbeat.json")
}
func (m *updateManager) requestPath(id string) string {
	return filepath.Join(m.requestsDir(), id+".json")
}
func (m *updateManager) statusPath(id string) string {
	return filepath.Join(m.tasksDir(), id+".json")
}
func (m *updateManager) logPath(id string) string {
	return filepath.Join(m.tasksDir(), id+".log")
}

func (m *updateManager) agentOnline() bool {
	info, err := os.Stat(m.heartbeatPath())
	if err != nil {
		return false
	}
	age := m.now().Sub(info.ModTime())
	return age >= -10*time.Second && age <= agentHeartbeatTTL
}

func (m *updateManager) Capability() syncCapability {
	manual := "docker compose pull api web && docker compose up -d --no-deps api web"
	agentOnline := m.agentOnline()
	if strings.TrimSpace(m.s.cfg.UpdateCommand) != "" {
		return syncCapability{
			Supported: true, Mode: "command", AgentOnline: agentOnline,
			Reason:        "将执行服务端配置的 FIREFLY_UPDATE_COMMAND 同步命令",
			ManualCommand: manual,
		}
	}
	if agentOnline {
		return syncCapability{
			Supported: true, Mode: "compose-agent", AgentOnline: true,
			Reason:        "宿主机更新代理在线：将安全快进代码（若存在 Git 仓库）、拉取镜像并滚动重启 api / web，不改动文章与数据库卷",
			ManualCommand: manual,
		}
	}
	return syncCapability{
		Supported: false, Mode: "unavailable", AgentOnline: false,
		Reason:        "未检测到宿主机更新代理（updater 服务未运行或心跳超时）。可点击下方命令在服务器手动更新，或升级 docker-compose.yml 启动 updater 服务后重试",
		ManualCommand: manual,
	}
}

func taskStatusTerminal(status string) bool {
	return status == "success" || status == "failed"
}

func (m *updateManager) appendLog(id, line string) {
	m.ioMu.Lock()
	defer m.ioMu.Unlock()
	line = strings.TrimRight(strings.ReplaceAll(line, "\r", ""), "\n")
	if line == "" {
		return
	}
	if len([]rune(line)) > 4000 {
		line = string([]rune(line)[:4000]) + "…"
	}
	path := m.logPath(id)
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	if info, err := os.Stat(path); err == nil && info.Size() > 8<<20 {
		return // 单个任务最多保留 8MB 日志，避免异常脚本撑满磁盘
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(f, "[%s] %s\n", m.now().Format("15:04:05"), line)
	_ = f.Close()
}

func (m *updateManager) writeDiskTask(task syncTaskDTO) {
	m.ioMu.Lock()
	defer m.ioMu.Unlock()
	finished := ""
	if task.FinishedAt != nil {
		finished = *task.FinishedAt
	}
	disk := taskDiskStatus{
		ID: task.ID, Status: task.Status, Mode: task.Mode, Phase: task.Phase,
		TargetCommit: task.TargetCommit, FromCommit: task.FromCommit, ToCommit: task.ToCommit,
		Message: task.Message, StartedAt: task.StartedAt, FinishedAt: finished,
	}
	encoded, err := json.Marshal(disk)
	if err == nil {
		_ = writeFileAtomic(m.statusPath(task.ID), encoded)
	}
}

func (m *updateManager) updateTask(id string, mutate func(*syncTaskDTO)) {
	m.ioMu.Lock()
	defer m.ioMu.Unlock()
	task, err := m.readTaskLocked(id, false)
	if err != nil {
		return
	}
	mutate(&task)
	finished := ""
	if task.FinishedAt != nil {
		finished = *task.FinishedAt
	}
	encoded, _ := json.Marshal(taskDiskStatus{
		ID: task.ID, Status: task.Status, Mode: task.Mode, Phase: task.Phase,
		TargetCommit: task.TargetCommit, FromCommit: task.FromCommit, ToCommit: task.ToCommit,
		Message: task.Message, StartedAt: task.StartedAt, FinishedAt: finished,
	})
	_ = writeFileAtomic(m.statusPath(task.ID), encoded)
	_ = m.saveTaskDB(task, "")
}

func (m *updateManager) saveTaskDB(task syncTaskDTO, logsText string) error {
	var finished any
	if task.FinishedAt != nil {
		finished = *task.FinishedAt
	}
	_, err := m.s.db.DB.Exec(
		`INSERT INTO sync_runs (id, status, mode, phase, target_commit, from_commit, to_commit, message, logs, started_at, finished_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET status=excluded.status, mode=excluded.mode, phase=excluded.phase,
		 target_commit=excluded.target_commit, from_commit=excluded.from_commit, to_commit=excluded.to_commit,
		 message=excluded.message, logs=excluded.logs, started_at=excluded.started_at, finished_at=excluded.finished_at`,
		task.ID, task.Status, task.Mode, task.Phase, task.TargetCommit, task.FromCommit, task.ToCommit,
		task.Message, logsText, task.StartedAt, finished,
	)
	return err
}

func (m *updateManager) dbTask(id string) (syncTaskDTO, string, error) {
	var task syncTaskDTO
	var finished sql.NullString
	var logs string
	err := m.s.db.DB.QueryRow(
		`SELECT id, status, mode, phase, target_commit, from_commit, to_commit, message, logs, started_at, finished_at
		 FROM sync_runs WHERE id = ?`, id,
	).Scan(&task.ID, &task.Status, &task.Mode, &task.Phase, &task.TargetCommit, &task.FromCommit,
		&task.ToCommit, &task.Message, &logs, &task.StartedAt, &finished)
	task.Logs = []string{}
	if finished.Valid {
		value := finished.String
		task.FinishedAt = &value
	}
	return task, logs, err
}

func (m *updateManager) readDiskTask(id string) (taskDiskStatus, error) {
	var disk taskDiskStatus
	raw, err := os.ReadFile(m.statusPath(id))
	if err != nil {
		return disk, err
	}
	err = json.Unmarshal(raw, &disk)
	return disk, err
}

func (m *updateManager) readTask(id string, includeLogs bool) (syncTaskDTO, error) {
	if !taskIDPattern.MatchString(id) {
		return syncTaskDTO{}, sql.ErrNoRows
	}
	m.ioMu.Lock()
	defer m.ioMu.Unlock()
	return m.readTaskLocked(id, includeLogs)
}

func (m *updateManager) readTaskLocked(id string, includeLogs bool) (syncTaskDTO, error) {
	task, _, dbErr := m.dbTask(id)
	if dbErr != nil && !errors.Is(dbErr, sql.ErrNoRows) {
		return task, dbErr
	}
	if disk, err := m.readDiskTask(id); err == nil {
		finished := (*string)(nil)
		if disk.FinishedAt != "" {
			value := disk.FinishedAt
			finished = &value
		}
		task = syncTaskDTO{
			ID: id, Status: disk.Status, Mode: disk.Mode, Phase: disk.Phase,
			TargetCommit: disk.TargetCommit, FromCommit: disk.FromCommit, ToCommit: disk.ToCommit,
			Message: disk.Message, Logs: []string{}, StartedAt: disk.StartedAt, FinishedAt: finished,
		}
	}
	if dbErr != nil && errors.Is(dbErr, sql.ErrNoRows) && task.ID == "" {
		return task, sql.ErrNoRows
	}
	logsTail := readTailText(m.logPath(id), maxLogBytes)
	if includeLogs {
		task.Logs = splitLogLines(logsTail)
	}
	// 状态文件进入终态而 SQLite 仍是运行态时（例如 API 重启期间 updater 已完成），回写数据库。
	if taskStatusTerminal(task.Status) {
		var finished any
		if task.FinishedAt != nil {
			finished = *task.FinishedAt
		}
		_, _ = m.s.db.DB.Exec(
			`UPDATE sync_runs SET status=?, mode=?, phase=?, target_commit=?, from_commit=?, to_commit=?, message=?, logs=?, finished_at=? WHERE id=?`,
			task.Status, task.Mode, task.Phase, task.TargetCommit, task.FromCommit, task.ToCommit, task.Message,
			logsTail, finished, task.ID,
		)
	}
	return task, nil
}

func readTailText(path string, maxBytes int64) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return ""
	}
	start := int64(0)
	if info.Size() > maxBytes {
		start = info.Size() - maxBytes
	}
	if _, err := f.Seek(start, io.SeekStart); err != nil {
		return ""
	}
	data, _ := io.ReadAll(io.LimitReader(f, maxBytes))
	text := strings.TrimPrefix(string(data), "\xef\xbb\xbf")
	return text
}

func splitLogLines(text string) []string {
	lines := make([]string, 0)
	for _, line := range strings.Split(strings.TrimRight(text, "\n"), "\n") {
		line = strings.TrimSuffix(line, "\r")
		if line != "" {
			lines = append(lines, line)
		}
	}
	return lines
}

func (m *updateManager) activeTask() *syncTaskDTO {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.activeTaskLocked()
}

func (m *updateManager) activeTaskLocked() *syncTaskDTO {
	rows, err := m.s.db.DB.Query(`SELECT id, started_at FROM sync_runs WHERE status IN ('queued', 'running') ORDER BY started_at DESC LIMIT 10`)
	if err != nil {
		return nil
	}
	type candidate struct{ id, started string }
	list := make([]candidate, 0)
	for rows.Next() {
		var item candidate
		if rows.Scan(&item.id, &item.started) == nil {
			list = append(list, item)
		}
	}
	rows.Close()
	for _, item := range list {
		started := scanTime(item.started)
		if !started.IsZero() && m.now().Sub(started) > syncStaleAfter {
			finished := m.now().UTC().Format(time.RFC3339)
			_, _ = m.s.db.DB.Exec(`UPDATE sync_runs SET status='failed', phase='timeout', message=?, finished_at=? WHERE id=? AND status IN ('queued','running')`,
				"同步任务超时未完成，请检查更新代理状态后重试", finished, item.id)
			m.updateTask(item.id, func(task *syncTaskDTO) {
				if !taskStatusTerminal(task.Status) {
					task.Status, task.Phase, task.Message = "failed", "timeout", "同步任务超时未完成，请检查更新代理状态后重试"
					task.FinishedAt = &finished
				}
			})
			continue
		}
		task, err := m.readTask(item.id, false)
		if err == nil && !taskStatusTerminal(task.Status) {
			return &task
		}
	}
	return nil
}

func (m *updateManager) recentTasks(limit int) []syncTaskDTO {
	m.activeTask() // 先收敛文件中的最新终态，确保历史记录准确
	rows, err := m.s.db.DB.Query(
		`SELECT id, status, mode, phase, target_commit, from_commit, to_commit, message, started_at, finished_at
		 FROM sync_runs ORDER BY started_at DESC LIMIT ?`, limit,
	)
	if err != nil {
		return []syncTaskDTO{}
	}
	defer rows.Close()
	items := make([]syncTaskDTO, 0)
	for rows.Next() {
		var task syncTaskDTO
		var finished sql.NullString
		if rows.Scan(&task.ID, &task.Status, &task.Mode, &task.Phase, &task.TargetCommit, &task.FromCommit,
			&task.ToCommit, &task.Message, &task.StartedAt, &finished) == nil {
			task.Logs = []string{}
			if finished.Valid {
				value := finished.String
				task.FinishedAt = &value
			}
			items = append(items, task)
		}
	}
	return items
}

func (m *updateManager) Start(targetCommit string) (syncTaskDTO, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	capability := m.Capability()
	if !capability.Supported {
		return syncTaskDTO{}, fmt.Errorf("%w：%s", errSyncUnsupported, capability.Reason)
	}
	if active := m.activeTaskLocked(); active != nil {
		return syncTaskDTO{}, errSyncRunning
	}
	now := m.now().UTC()
	id := "sync-" + now.Format("20060102-150405") + "-" + randomToken(3)
	task := syncTaskDTO{
		ID: id, Status: "running", Mode: capability.Mode, Phase: "prepare",
		TargetCommit: targetCommit, StartedAt: now.Format(time.RFC3339), Logs: []string{},
		Message: "正在准备同步上游",
	}
	if capability.Mode == "compose-agent" {
		task.Status, task.Phase, task.Message = "queued", "queued", "已提交请求，等待宿主机更新代理接单"
	}
	_ = writeFileAtomic(m.logPath(id), nil)
	m.appendLog(id, task.Message)
	m.writeDiskTask(task)
	if err := m.saveTaskDB(task, ""); err != nil {
		return task, err
	}
	if capability.Mode == "compose-agent" {
		payload := map[string]any{
			"id": id, "branch": m.s.upstreams.branch(), "targetCommit": targetCommit,
			"requestedAt": now.Format(time.RFC3339),
		}
		encoded, _ := json.Marshal(payload)
		if err := writeFileAtomic(m.requestPath(id), encoded); err != nil {
			finished := m.now().UTC().Format(time.RFC3339)
			task.Status, task.Phase, task.Message, task.FinishedAt = "failed", "queue", "无法写入同步请求队列", &finished
			m.writeDiskTask(task)
			_ = m.saveTaskDB(task, "")
			return syncTaskDTO{}, err
		}
		return task, nil
	}
	go m.runCommandTask(id, strings.TrimSpace(m.s.cfg.UpdateCommand), targetCommit, m.s.upstreams.branch())
	return task, nil
}

func (m *updateManager) runCommandTask(id, command, targetCommit, branch string) {
	ctx, cancel := context.WithTimeout(context.Background(), syncTaskTimeout)
	defer cancel()
	dir := strings.TrimSpace(m.s.cfg.DeployDir)
	if dir == "" {
		dir, _ = os.Getwd()
	}
	m.updateTask(id, func(task *syncTaskDTO) {
		task.Status, task.Phase, task.Message = "running", "command", "正在执行同步命令"
	})
	err := m.run(ctx, dir, command, []string{
		"FIREFLY_UPSTREAM_BRANCH=" + branch,
		"FIREFLY_TARGET_COMMIT=" + targetCommit,
		"FIREFLY_UPSTREAM_REPOSITORY=" + m.s.upstreams.repository(),
	}, func(line string) { m.appendLog(id, line) })

	// 同步可能改动了挂载目录中的 Markdown 内容；无论成功失败都刷新内存与索引保持一致。
	_ = m.s.content.Load()
	if indexErr := m.s.rebuildSearchIndex(); indexErr != nil {
		m.appendLog(id, "索引刷新警告："+indexErr.Error())
	}
	finished := m.now().UTC().Format(time.RFC3339)
	m.updateTask(id, func(task *syncTaskDTO) {
		task.FinishedAt = &finished
		if err != nil {
			task.Status, task.Phase, task.Message = "failed", "failed", "同步命令执行失败，请查看日志"
		} else {
			task.Status, task.Phase, task.Message = "success", "done", "同步命令执行完成，内容索引已刷新"
			if commit := gitHead(dir); commit != "" {
				task.ToCommit = commit
			} else if task.ToCommit == "" {
				task.ToCommit = targetCommit
			}
		}
	})
	m.s.log.Info("sync command finished", "task", id, "success", err == nil)
}

func gitHead(dir string) string {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "git", "-C", dir, "rev-parse", "HEAD").Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

func runShellCommand(ctx context.Context, dir, command string, extraEnv []string, onLine func(string)) error {
	var cmd *exec.Cmd
	if runtime.GOOS == "windows" {
		cmd = exec.CommandContext(ctx, "cmd", "/C", command)
	} else {
		cmd = exec.CommandContext(ctx, "/bin/sh", "-c", command)
	}
	if dir != "" {
		cmd.Dir = dir
	}
	cmd.Env = append(os.Environ(), extraEnv...)
	reader, writer, err := os.Pipe()
	if err != nil {
		return err
	}
	cmd.Stdout, cmd.Stderr = writer, writer
	if err := cmd.Start(); err != nil {
		reader.Close()
		writer.Close()
		return err
	}
	_ = writer.Close() // 子进程持有写端描述符，父进程关闭写端后读取端可在子进程退出时收到 EOF
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 64*1024), 1024*1024)
	for scanner.Scan() {
		onLine(scanner.Text())
	}
	scanErr := scanner.Err()
	_ = reader.Close()
	waitErr := cmd.Wait()
	if ctx.Err() != nil {
		return fmt.Errorf("同步执行超时或被取消: %w", ctx.Err())
	}
	if waitErr != nil {
		return waitErr
	}
	return scanErr
}

func (s *Server) updateOverview(c *gin.Context) {
	active := s.updates.activeTask()
	history := s.updates.recentTasks(10)
	var lastTask *syncTaskDTO
	if len(history) > 0 {
		lastTask = &history[0]
	}
	lastCheck := s.upstreams.snapshot()
	response.OK(c, gin.H{
		"update":      lastCheck,
		"sync":        s.updates.Capability(),
		"activeTask":  active,
		"lastTask":    lastTask,
		"history":     history,
		"lastChecked": lastCheck != nil,
	})
}

func (s *Server) startSync(c *gin.Context) {
	var input struct {
		TargetCommit string `json:"targetCommit"`
	}
	if c.Request.Body != nil {
		if err := c.ShouldBindJSON(&input); err != nil && !errors.Is(err, io.EOF) {
			response.BadRequest(c, "请求参数校验失败")
			return
		}
	}
	target := strings.TrimSpace(input.TargetCommit)
	if target != "" {
		if !hexCommitPattern.MatchString(target) {
			response.BadRequest(c, "targetCommit 必须是 7–40 位十六进制提交哈希")
			return
		}
	} else if cached := s.upstreams.snapshot(); cached != nil && cached.Latest != nil {
		target = cached.Latest.SHA
	} else {
		// 无缓存时尽力获取一次最新提交作为展示目标；失败不阻断镜像同步（同步代理按分支拉取）。
		ctx, cancel := context.WithTimeout(c.Request.Context(), 10*time.Second)
		if status, err := s.upstreams.Check(ctx, false); err == nil && status.Latest != nil {
			target = status.Latest.SHA
		}
		cancel()
	}
	task, err := s.updates.Start(target)
	if err != nil {
		switch {
		case errors.Is(err, errSyncRunning):
			response.Conflict(c, "已有上游同步任务正在进行，请等待当前任务完成")
		case errors.Is(err, errSyncUnsupported):
			response.Error(c, http.StatusConflict, response.CodeConflict, strings.TrimPrefix(err.Error(), errSyncUnsupported.Error()+"："))
		default:
			s.log.Error("start upstream sync", "error", err)
			response.Internal(c)
		}
		return
	}
	response.Accepted(c, task)
}

func (s *Server) getUpdateTask(c *gin.Context) {
	id := c.Param("id")
	task, err := s.updates.readTask(id, true)
	if errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "同步任务不存在")
		return
	}
	if err != nil {
		s.log.Error("read sync task", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, task)
}
