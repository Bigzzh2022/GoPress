package buildinfo

// 构建信息由 cmd/firefly-api 的 -ldflags 注入后同步到这里，供更新检查接口读取。
var (
	Version   = "dev"
	Commit    = "unknown"
	BuildTime = "unknown"
)

func ShortCommit() string {
	if len(Commit) > 7 {
		return Commit[:7]
	}
	if Commit == "" {
		return "unknown"
	}
	return Commit
}
