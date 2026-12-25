package config

import "testing"

func TestLoadWithoutConfigFileWorksAcrossPlatforms(t *testing.T) {
	t.Chdir(t.TempDir()) // 空目录中没有 config.yaml
	t.Setenv("FIREFLY_ADDR", "127.0.0.1:19099")
	t.Setenv("FIREFLY_UPSTREAM_BRANCH", "release-test")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("missing optional config.yaml must not fail on any OS: %v", err)
	}
	if cfg.Addr != "127.0.0.1:19099" || cfg.UpstreamBranch != "release-test" || cfg.UpstreamRepository == "" {
		t.Fatalf("environment overrides not applied: %+v", cfg)
	}
}
