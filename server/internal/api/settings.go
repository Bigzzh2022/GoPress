package api

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type configModule struct {
	Key     string
	Title   string
	Group   string
	Default map[string]any
}

// configModules 对应《接口文档.md》第十节的 26 个配置分区。
var configModules = []configModule{
	{"site", "站点配置", "基础", map[string]any{"title": "Firefly", "subtitle": "清新美观的博客主题", "description": "", "siteURL": "", "startDate": "", "lang": "zh-CN"}},
	{"profile", "个人资料", "基础", map[string]any{"name": "Firefly", "bio": "你好，我是 Firefly", "avatar": "", "links": []any{}}},
	{"navbar", "导航栏", "基础", map[string]any{"title": "Firefly", "links": []any{}}},
	{"sidebar", "侧边栏", "基础", map[string]any{"enable": true, "position": "right", "components": []any{}}},
	{"backgroundWallpaper", "背景壁纸", "外观", map[string]any{"mode": "banner", "desktop": []any{}, "mobile": []any{}}},
	{"announcement", "公告", "外观", map[string]any{"enable": false, "title": "", "content": ""}},
	{"gallery", "相册", "内容", map[string]any{"enable": true, "albums": []any{}}},
	{"sponsor", "赞助", "内容", map[string]any{"enable": false, "methods": []any{}}},
	{"friends", "友链", "内容", map[string]any{"enable": true, "randomizeSort": false}},
	{"friendsPage", "友链页面", "内容", map[string]any{"enable": true, "title": "友链"}},
	{"booknav", "书签导航", "内容", map[string]any{"enable": false, "items": []any{}}},
	{"booknavPage", "书签页面", "内容", map[string]any{"enable": false, "title": "导航"}},
	{"dynamic", "动态", "内容", map[string]any{"enable": true, "title": "动态"}},
	{"coverImage", "封面图", "外观", map[string]any{"enable": true, "mode": "banner"}},
	{"comment", "评论", "功能", map[string]any{
		"provider": "none", "enabled": false,
		"waline": nil, "twikoo": nil, "giscus": nil, "disqus": nil,
	}},
	{"musicPlayer", "音乐播放器", "功能", map[string]any{
		"mode": "meting", "autoplay": false, "localPlaylist": nil,
		"meting": map[string]any{"server": "netease", "type": "playlist", "id": "", "fallbackApis": []any{}},
	}},
	{"sakura", "樱花特效", "外观", map[string]any{"enable": false}},
	{"live2dWidget", "Live2D 看板娘", "外观", map[string]any{"enable": false}},
	{"spineModel", "Spine 模型", "外观", map[string]any{"enable": false}},
	{"displaySettings", "显示设置", "外观", map[string]any{"theme": "light", "hue": 215, "postsPerPage": 10}},
	{"analytics", "统计", "功能", map[string]any{"enable": false, "provider": ""}},
	{"expressiveCode", "代码块", "外观", map[string]any{"theme": "github-dark"}},
	{"mermaid", "Mermaid 图表", "功能", map[string]any{"enable": false}},
	{"plantuml", "PlantUML 图表", "功能", map[string]any{"enable": false}},
	{"font", "字体", "外观", map[string]any{"family": ""}},
	{"license", "许可协议", "功能", map[string]any{"enable": true, "name": "CC BY-NC-SA 4.0", "url": ""}},
}

func findModule(key string) (configModule, bool) {
	for _, module := range configModules {
		if module.Key == key {
			return module, true
		}
	}
	return configModule{}, false
}

func (s *Server) overlayOf(key string) map[string]any {
	var raw string
	err := s.db.DB.QueryRow(`SELECT overlay FROM configs WHERE key = ?`, key).Scan(&raw)
	if err != nil {
		return map[string]any{}
	}
	overlay := map[string]any{}
	if err := json.Unmarshal([]byte(raw), &overlay); err != nil {
		return map[string]any{}
	}
	return overlay
}

func (s *Server) effectiveConfig(key string) (map[string]any, error) {
	module, ok := findModule(key)
	if !ok {
		return nil, fmt.Errorf("unknown config module: %s", key)
	}
	effective := deepMerge(module.Default, s.overlayOf(key))
	return effective, nil
}

// publicConfigKeys 是前台渲染所需的配置分区；管理向配置不对匿名用户暴露。
var publicConfigKeys = []string{
	"site", "profile", "navbar", "sidebar", "backgroundWallpaper",
	"announcement", "displaySettings", "comment", "musicPlayer",
	"friends", "dynamic", "gallery", "font", "license", "coverImage",
}

func (s *Server) publicConfigs(c *gin.Context) {
	result := make(map[string]any, len(publicConfigKeys))
	for _, key := range publicConfigKeys {
		effective, err := s.effectiveConfig(key)
		if err != nil {
			continue
		}
		result[key] = effective
	}
	response.OK(c, result)
}

func (s *Server) publicConfig(c *gin.Context) {
	key := c.Param("key")
	allowed := false
	for _, item := range publicConfigKeys {
		if item == key {
			allowed = true
			break
		}
	}
	if !allowed {
		response.NotFound(c, "配置模块不存在")
		return
	}
	effective, err := s.effectiveConfig(key)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, effective)
}

func (s *Server) listConfigs(c *gin.Context) {
	overridden := map[string]bool{}
	rows, err := s.db.DB.Query(`SELECT key FROM configs`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var key string
			if rows.Scan(&key) == nil {
				overridden[key] = true
			}
		}
	}
	items := make([]gin.H, 0, len(configModules))
	for _, module := range configModules {
		items = append(items, gin.H{
			"key": module.Key, "title": module.Title, "group": module.Group, "overridden": overridden[module.Key],
		})
	}
	response.OK(c, items)
}

func (s *Server) getConfig(c *gin.Context) {
	key := c.Param("key")
	module, ok := findModule(key)
	if !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	overlay := s.overlayOf(key)
	response.OK(c, gin.H{
		"key": key, "effective": deepMerge(module.Default, overlay),
		"overlay": overlay, "schema": schemaFor(module.Default),
	})
}

func (s *Server) updateConfig(c *gin.Context) {
	key := c.Param("key")
	module, ok := findModule(key)
	if !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	var patch map[string]any
	if err := c.ShouldBindJSON(&patch); err != nil {
		response.BadRequest(c, "配置必须是 JSON 对象")
		return
	}
	if err := validateAgainst(module.Default, patch, ""); err != nil {
		response.Error(c, 422, response.CodeSchema, err.Error())
		return
	}
	merged := deepMerge(s.overlayOf(key), patch)
	encoded, err := json.Marshal(merged)
	if err != nil {
		response.Internal(c)
		return
	}
	if _, err := s.db.DB.Exec(
		`INSERT INTO configs (key, overlay, updated_at) VALUES (?, ?, datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET overlay = excluded.overlay, updated_at = excluded.updated_at`,
		key, string(encoded),
	); err != nil {
		s.log.Error("save config", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{
		"key": key, "effective": deepMerge(module.Default, merged), "overlay": merged,
		"schema": schemaFor(module.Default),
	})
}

func (s *Server) resetConfig(c *gin.Context) {
	key := c.Param("key")
	if _, ok := findModule(key); !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	if _, err := s.db.DB.Exec(`DELETE FROM configs WHERE key = ?`, key); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"reset": true, "key": key})
}

func (s *Server) musicConfig(c *gin.Context) {
	effective, err := s.effectiveConfig("musicPlayer")
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, effective)
}

func (s *Server) musicPlaylist(c *gin.Context) {
	effective, err := s.effectiveConfig("musicPlayer")
	if err != nil {
		response.Internal(c)
		return
	}
	if effective["mode"] == "local" {
		if playlist, ok := effective["localPlaylist"].([]any); ok {
			response.OK(c, playlist)
			return
		}
	}
	response.OK(c, []any{})
}

func (s *Server) commentsConfig(c *gin.Context) {
	effective, err := s.effectiveConfig("comment")
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, effective)
}

func (s *Server) updateMusicConfig(c *gin.Context) {
	s.updateModuleOverlay(c, "musicPlayer")
}

func (s *Server) updateCommentsConfig(c *gin.Context) {
	s.updateModuleOverlay(c, "comment")
}

func (s *Server) updateModuleOverlay(c *gin.Context, key string) {
	module, _ := findModule(key)
	var patch map[string]any
	if err := c.ShouldBindJSON(&patch); err != nil {
		response.BadRequest(c, "配置必须是 JSON 对象")
		return
	}
	if err := validateAgainst(module.Default, patch, ""); err != nil {
		response.Error(c, 422, response.CodeSchema, err.Error())
		return
	}
	merged := deepMerge(s.overlayOf(key), patch)
	encoded, _ := json.Marshal(merged)
	if _, err := s.db.DB.Exec(
		`INSERT INTO configs (key, overlay, updated_at) VALUES (?, ?, datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET overlay = excluded.overlay, updated_at = excluded.updated_at`,
		key, string(encoded),
	); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"key": key, "effective": deepMerge(module.Default, merged), "overlay": merged})
}

// deepMerge 递归合并计算覆盖层，保持默认值形状。
func deepMerge(base, overlay map[string]any) map[string]any {
	result := make(map[string]any, len(base)+len(overlay))
	for key, value := range base {
		result[key] = value
	}
	for key, value := range overlay {
		if nested, ok := value.(map[string]any); ok {
			if current, ok := result[key].(map[string]any); ok {
				result[key] = deepMerge(current, nested)
				continue
			}
		}
		result[key] = value
	}
	return result
}

// validateAgainst 校验覆盖层字段是否存在于默认结构且类型一致。
func validateAgainst(base map[string]any, patch map[string]any, prefix string) error {
	for key, value := range patch {
		def, ok := base[key]
		if !ok {
			return fmt.Errorf("未知配置项 %s%s", prefix, key)
		}
		if def == nil {
			continue // 默认值为 null 表示任意结构
		}
		if nested, ok := value.(map[string]any); ok {
			defMap, isMap := def.(map[string]any)
			if !isMap {
				return fmt.Errorf("配置项 %s%s 必须是对象", prefix, key)
			}
			if err := validateAgainst(defMap, nested, prefix+key+"."); err != nil {
				return err
			}
			continue
		}
		if !sameKind(def, value) {
			return fmt.Errorf("配置项 %s%s 类型不匹配", prefix, key)
		}
	}
	return nil
}

func sameKind(def, value any) bool {
	switch def.(type) {
	case string:
		_, ok := value.(string)
		return ok
	case bool:
		_, ok := value.(bool)
		return ok
	case float64, int:
		switch value.(type) {
		case float64, int:
			return true
		}
		return false
	case []any:
		_, ok := value.([]any)
		return ok
	case map[string]any:
		_, ok := value.(map[string]any)
		return ok
	}
	return true
}

func schemaFor(value any) map[string]any {
	switch typed := value.(type) {
	case map[string]any:
		properties := map[string]any{}
		keys := make([]string, 0, len(typed))
		for key := range typed {
			keys = append(keys, key)
		}
		sort.Strings(keys)
		for _, key := range keys {
			properties[key] = schemaFor(typed[key])
		}
		return map[string]any{"type": "object", "properties": properties}
	case []any:
		var items any = map[string]any{}
		if len(typed) > 0 {
			items = schemaFor(typed[0])
		}
		return map[string]any{"type": "array", "items": items}
	case string:
		return map[string]any{"type": "string"}
	case bool:
		return map[string]any{"type": "boolean"}
	case float64, int:
		return map[string]any{"type": "number"}
	default:
		return map[string]any{}
	}
}
