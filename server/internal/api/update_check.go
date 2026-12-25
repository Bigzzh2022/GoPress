package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/buildinfo"
	"firefly/internal/config"
	"firefly/internal/response"
)

const (
	upstreamCacheTTL = 5 * time.Minute
	upstreamMaxItems = 30
)

var repositoryPattern = regexp.MustCompile(`^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`)
var hexCommitPattern = regexp.MustCompile(`^[0-9a-fA-F]{7,40}$`)

type upstreamBuildInfo struct {
	Version     string `json:"version"`
	Commit      string `json:"commit"`
	ShortCommit string `json:"short_commit"`
	BuildTime   string `json:"build_time"`
}

type upstreamCommit struct {
	SHA      string `json:"sha"`
	ShortSHA string `json:"short_sha"`
	Message  string `json:"message"`
	Author   string `json:"author"`
	Date     string `json:"date"`
	URL      string `json:"url"`
}

type upstreamStatus struct {
	Repository      string            `json:"repository"`
	Branch          string            `json:"branch"`
	Current         upstreamBuildInfo `json:"current"`
	Latest          *upstreamCommit   `json:"latest"`
	Behind          int               `json:"behind"`
	UpdateAvailable bool              `json:"update_available"`
	Comparable      bool              `json:"comparable"`
	CompareURL      string            `json:"compare_url"`
	Commits         []upstreamCommit  `json:"commits"`
	CheckedAt       string            `json:"checked_at"`
	Cached          bool              `json:"cached"`
}

type upstreamAPIError struct {
	Status     int
	Message    string
	RetryAfter string
}

func (e *upstreamAPIError) Error() string {
	return fmt.Sprintf("github api returned %d: %s", e.Status, e.Message)
}

type upstreamChecker struct {
	cfg    *config.Config
	client *http.Client
	now    func() time.Time

	mu        sync.Mutex
	cached    *upstreamStatus
	checkedAt time.Time
}

func newUpstreamChecker(cfg *config.Config) *upstreamChecker {
	checker := &upstreamChecker{
		cfg: cfg, client: &http.Client{Timeout: 10 * time.Second}, now: time.Now,
	}
	checker.loadPersisted()
	return checker
}

func (c *upstreamChecker) cacheFile() string {
	return filepath.Join(c.cfg.DataDir, "upstream-last-check.json")
}

func (c *upstreamChecker) loadPersisted() {
	raw, err := os.ReadFile(c.cacheFile())
	if err != nil {
		return
	}
	var status upstreamStatus
	if json.Unmarshal(raw, &status) != nil || status.Repository == "" {
		return
	}
	parsed := scanTime(status.CheckedAt)
	c.cached = &status
	c.checkedAt = parsed
}

func (c *upstreamChecker) persist(status upstreamStatus) {
	encoded, err := json.Marshal(status)
	if err != nil {
		return
	}
	_ = writeFileAtomic(c.cacheFile(), encoded)
}

func writeFileAtomic(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".atomic-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	if err := tmp.Chmod(0o644); err != nil {
		tmp.Close()
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(name, path)
}

func (c *upstreamChecker) repository() string {
	if repo := strings.TrimSpace(c.cfg.UpstreamRepository); repo != "" {
		return repo
	}
	return "Bigzzh2022/GoPress"
}

func (c *upstreamChecker) branch() string {
	if branch := strings.TrimSpace(c.cfg.UpstreamBranch); branch != "" {
		return branch
	}
	return "main"
}

func validateUpstreamBranch(branch string) error {
	branch = strings.TrimSpace(branch)
	if branch == "" || len(branch) > 100 {
		return errors.New("上游分支名称无效")
	}
	if !regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._/-]*$`).MatchString(branch) {
		return errors.New("上游分支名称只能包含字母、数字、点、下划线、斜杠与连字符")
	}
	if strings.Contains(branch, "..") || strings.Contains(branch, "//") || strings.Contains(branch, "@{") ||
		strings.HasSuffix(branch, "/") || strings.HasSuffix(branch, ".") || strings.HasSuffix(branch, ".lock") {
		return errors.New("上游分支名称不符合 Git 引用规范")
	}
	return nil
}

func (c *upstreamChecker) snapshot() *upstreamStatus {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.cached == nil {
		return nil
	}
	copyStatus := *c.cached
	copyStatus.Cached = true
	return &copyStatus
}

func (c *upstreamChecker) Check(ctx context.Context, force bool) (upstreamStatus, error) {
	// 串行化检查请求，避免管理页并发刷新耗尽匿名 GitHub API 配额。
	c.mu.Lock()
	defer c.mu.Unlock()
	if !force && c.cached != nil && c.now().Sub(c.checkedAt) < upstreamCacheTTL {
		status := *c.cached
		status.Cached = true
		return status, nil
	}
	repository := c.repository()
	if !repositoryPattern.MatchString(repository) {
		return upstreamStatus{}, errors.New("上游仓库配置无效，应为 owner/repo 格式")
	}
	branch := c.branch()
	if err := validateUpstreamBranch(branch); err != nil {
		return upstreamStatus{}, err
	}
	status, err := c.fetch(ctx, repository, branch)
	if err != nil {
		return upstreamStatus{}, err
	}
	c.cached = &status
	c.checkedAt = c.now()
	c.persist(status)
	return status, nil
}

func (c *upstreamChecker) baseURL() string {
	base := strings.TrimRight(strings.TrimSpace(c.cfg.UpstreamAPIBase), "/")
	if base == "" {
		return "https://api.github.com"
	}
	return base
}

func (c *upstreamChecker) fetch(ctx context.Context, repository, branch string) (upstreamStatus, error) {
	commits, err := c.fetchCommits(ctx, repository, branch)
	if err != nil {
		return upstreamStatus{}, err
	}
	commit := strings.TrimSpace(buildinfo.Commit)
	shortCommit := strings.TrimSpace(buildinfo.ShortCommit())
	status := upstreamStatus{
		Repository: repository,
		Branch:     branch,
		Current: upstreamBuildInfo{
			Version: defaultString(buildinfo.Version, "dev"), Commit: defaultString(commit, "unknown"),
			ShortCommit: defaultString(shortCommit, "unknown"), BuildTime: defaultString(buildinfo.BuildTime, "unknown"),
		},
		Commits:   make([]upstreamCommit, 0),
		CheckedAt: c.now().UTC().Format(time.RFC3339),
	}
	if len(commits) > 0 {
		latest := commits[0]
		status.Latest = &latest
	}
	if !hexCommitPattern.MatchString(commit) {
		return status, nil
	}
	status.CompareURL = fmt.Sprintf("https://github.com/%s/compare/%s...%s", repository, url.PathEscape(commit), url.PathEscape(branch))
	var comparison compareResponse
	path := fmt.Sprintf("/repos/%s/compare/%s...%s", escapeRepositoryPath(repository), url.PathEscape(commit), url.PathEscape(branch))
	if err := c.getJSON(ctx, path, &comparison); err != nil {
		var apiErr *upstreamAPIError
		if errors.As(err, &apiErr) && apiErr.Status == http.StatusNotFound {
			// 本地提交或已被 force-push 的历史提交在远端不存在：仍返回分支最新信息。
			return status, nil
		}
		return upstreamStatus{}, err
	}
	status.Comparable = true
	if comparison.HTMLURL != "" {
		status.CompareURL = comparison.HTMLURL
	}
	switch comparison.Status {
	case "identical", "behind":
		status.Behind = 0
		status.UpdateAvailable = false
	case "ahead", "diverged":
		status.Behind = comparison.AheadBy
		status.UpdateAvailable = comparison.AheadBy > 0
		if len(comparison.Commits) > 0 {
			status.Commits = toUpstreamCommits(comparison.Commits)
		}
	}
	return status, nil
}

func (c *upstreamChecker) fetchCommits(ctx context.Context, repository, branch string) ([]upstreamCommit, error) {
	path := fmt.Sprintf("/repos/%s/commits?sha=%s&per_page=%d", escapeRepositoryPath(repository), url.QueryEscape(branch), upstreamMaxItems)
	var commits []githubCommitPayload
	if err := c.getJSON(ctx, path, &commits); err != nil {
		return nil, err
	}
	return toUpstreamCommits(commits), nil
}

func (c *upstreamChecker) getJSON(ctx context.Context, path string, target any) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL()+path, nil)
	if err != nil {
		return err
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	request.Header.Set("User-Agent", "GoPress-Update-Check")
	request.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	if token := strings.TrimSpace(c.cfg.GitHubToken); token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	response, err := c.client.Do(request)
	if err != nil {
		return fmt.Errorf("请求 GitHub 失败: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(response.Body, 2048))
		var payload struct {
			Message string `json:"message"`
		}
		_ = json.Unmarshal(body, &payload)
		message := strings.TrimSpace(payload.Message)
		if message == "" {
			message = strings.TrimSpace(string(body))
		}
		return &upstreamAPIError{Status: response.StatusCode, Message: message, RetryAfter: response.Header.Get("Retry-After")}
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(target); err != nil {
		return fmt.Errorf("解析 GitHub 响应失败: %w", err)
	}
	return nil
}

func escapeRepositoryPath(repository string) string {
	parts := strings.Split(repository, "/")
	for i := range parts {
		parts[i] = url.PathEscape(parts[i])
	}
	return strings.Join(parts, "/")
}

type githubCommitPayload struct {
	SHA     string `json:"sha"`
	HTMLURL string `json:"html_url"`
	Commit  struct {
		Message string `json:"message"`
		Author  struct {
			Name string `json:"name"`
			Date string `json:"date"`
		} `json:"author"`
	} `json:"commit"`
}

type compareResponse struct {
	Status  string                `json:"status"`
	AheadBy int                   `json:"ahead_by"`
	HTMLURL string                `json:"html_url"`
	Commits []githubCommitPayload `json:"commits"`
}

func toUpstreamCommits(source []githubCommitPayload) []upstreamCommit {
	result := make([]upstreamCommit, 0, len(source))
	for _, item := range source {
		message := strings.TrimSpace(item.Commit.Message)
		if line := strings.SplitN(message, "\n", 2)[0]; line != "" {
			message = line
		}
		if runes := []rune(message); len(runes) > 200 {
			message = string(runes[:200]) + "…"
		}
		short := item.SHA
		if len(short) > 7 {
			short = short[:7]
		}
		result = append(result, upstreamCommit{
			SHA: item.SHA, ShortSHA: short, Message: message, Author: item.Commit.Author.Name,
			Date: item.Commit.Author.Date, URL: item.HTMLURL,
		})
	}
	return result
}

func defaultString(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}

func (s *Server) checkUpdates(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 25*time.Second)
	defer cancel()
	status, err := s.upstreams.Check(ctx, c.Query("force") == "true" || c.Query("force") == "1")
	if err != nil {
		var upstreamErr *upstreamAPIError
		if errors.As(err, &upstreamErr) {
			s.log.Warn("upstream update check rejected", "status", upstreamErr.Status, "message", upstreamErr.Message)
			if upstreamErr.RetryAfter != "" {
				c.Header("Retry-After", upstreamErr.RetryAfter)
			}
			if upstreamErr.Status == http.StatusForbidden || upstreamErr.Status == http.StatusTooManyRequests {
				response.Error(c, http.StatusServiceUnavailable, response.CodeRateLimited, "GitHub API 访问频率受限，请稍后重试或在服务端配置 FIREFLY_GITHUB_TOKEN")
				return
			}
			if upstreamErr.Status == http.StatusNotFound {
				response.Error(c, http.StatusBadGateway, response.CodeInternal, "未找到上游仓库或分支，请检查 FIREFLY_UPSTREAM_REPOSITORY / FIREFLY_UPSTREAM_BRANCH 配置")
				return
			}
			response.Error(c, http.StatusBadGateway, response.CodeInternal, "获取上游版本信息失败（GitHub 返回 "+strconvItoa(upstreamErr.Status)+"）")
			return
		}
		s.log.Warn("upstream update check failed", "error", err)
		response.Error(c, http.StatusBadGateway, response.CodeInternal, "无法完成上游检查："+err.Error())
		return
	}
	response.OK(c, status)
}

func strconvItoa(value int) string {
	return fmt.Sprintf("%d", value)
}
