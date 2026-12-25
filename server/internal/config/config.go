package config

import (
	"errors"
	"os"
	"strings"
	"time"

	"github.com/spf13/viper"
)

// Config 是服务的运行时配置，来自 config.yaml 与环境变量（前缀 FIREFLY_）。
type Config struct {
	Addr               string        `mapstructure:"addr"`
	DataDir            string        `mapstructure:"data_dir"`
	ContentDir         string        `mapstructure:"content_dir"`
	UploadsDir         string        `mapstructure:"uploads_dir"`
	AdminUser          string        `mapstructure:"admin_user"`
	AdminPassword      string        `mapstructure:"admin_password"`
	SessionTTL         time.Duration `mapstructure:"session_ttl"`
	AllowedOrigins     []string      `mapstructure:"allowed_origins"`
	BaseURL            string        `mapstructure:"base_url"`
	UpstreamRepository string        `mapstructure:"upstream_repository"`
	UpstreamBranch     string        `mapstructure:"upstream_branch"`
	UpstreamAPIBase    string        `mapstructure:"upstream_api_base"`
	GitHubToken        string        `mapstructure:"github_token"`
	UpdateCommand      string        `mapstructure:"update_command"`
	DeployDir          string        `mapstructure:"deploy_dir"`
}

func defaults() *Config {
	return &Config{
		Addr:               ":8080",
		DataDir:            "data",
		ContentDir:         "content/posts",
		UploadsDir:         "uploads",
		AdminUser:          "admin",
		AdminPassword:      "admin123",
		SessionTTL:         12 * time.Hour,
		AllowedOrigins:     []string{"http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173"},
		UpstreamRepository: "Bigzzh2022/GoPress",
		UpstreamBranch:     "main",
		UpstreamAPIBase:    "https://api.github.com",
	}
}

// Load 读取 config.yaml（若存在）并允许环境变量覆盖。
func Load() (*Config, error) {
	v := viper.New()
	cfg := defaults()
	v.SetConfigFile("config.yaml")
	v.SetConfigType("yaml")
	v.SetEnvPrefix("FIREFLY")
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()
	v.SetDefault("addr", cfg.Addr)
	v.SetDefault("data_dir", cfg.DataDir)
	v.SetDefault("content_dir", cfg.ContentDir)
	v.SetDefault("uploads_dir", cfg.UploadsDir)
	v.SetDefault("admin_user", cfg.AdminUser)
	v.SetDefault("admin_password", cfg.AdminPassword)
	v.SetDefault("session_ttl", cfg.SessionTTL)
	v.SetDefault("allowed_origins", cfg.AllowedOrigins)
	v.SetDefault("base_url", "")
	v.SetDefault("upstream_repository", cfg.UpstreamRepository)
	v.SetDefault("upstream_branch", cfg.UpstreamBranch)
	v.SetDefault("upstream_api_base", cfg.UpstreamAPIBase)
	v.SetDefault("github_token", "")
	v.SetDefault("update_command", "")
	v.SetDefault("deploy_dir", "")

	if err := v.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		// 使用错误类型与 os.ErrNotExist 跨平台判断（Windows 文案不含 "no such file"）。
		if !errors.As(err, &notFound) && !errors.Is(err, os.ErrNotExist) {
			return nil, err
		}
	}
	if err := v.Unmarshal(cfg); err != nil {
		return nil, err
	}
	return cfg, nil
}
