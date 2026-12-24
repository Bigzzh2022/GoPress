package config

import (
	"strings"
	"time"

	"github.com/spf13/viper"
)

// Config 是服务的运行时配置，来自 config.yaml 与环境变量（前缀 FIREFLY_）。
type Config struct {
	Addr           string        `mapstructure:"addr"`
	DataDir        string        `mapstructure:"data_dir"`
	ContentDir     string        `mapstructure:"content_dir"`
	UploadsDir     string        `mapstructure:"uploads_dir"`
	AdminUser      string        `mapstructure:"admin_user"`
	AdminPassword  string        `mapstructure:"admin_password"`
	SessionTTL     time.Duration `mapstructure:"session_ttl"`
	AllowedOrigins []string      `mapstructure:"allowed_origins"`
	BaseURL        string        `mapstructure:"base_url"`
}

func defaults() *Config {
	return &Config{
		Addr:           ":8080",
		DataDir:        "data",
		ContentDir:     "content/posts",
		UploadsDir:     "uploads",
		AdminUser:      "admin",
		AdminPassword:  "admin123",
		SessionTTL:     12 * time.Hour,
		AllowedOrigins: []string{"http://localhost:3000", "http://127.0.0.1:3000"},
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

	if err := v.ReadInConfig(); err != nil {
		if _, missing := err.(viper.ConfigFileNotFoundError); !missing {
			// 配置文件不存在是允许的；其它错误（权限、语法）需要暴露。
			if !strings.Contains(err.Error(), "no such file") {
				return nil, err
			}
		}
	}
	if err := v.Unmarshal(cfg); err != nil {
		return nil, err
	}
	return cfg, nil
}
