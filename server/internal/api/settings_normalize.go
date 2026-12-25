package api

import "strings"

func copyMap(in map[string]any) map[string]any {
	out := make(map[string]any, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

func toAnySlice(value any) ([]any, bool) {
	switch typed := value.(type) {
	case []any:
		return typed, true
	case string:
		return []any{typed}, true
	default:
		return nil, false
	}
}

func liftIntOrMapBool(src map[string]any, target map[string]any, desktopKey, mobileKey string) {
	raw, ok := src["enable"]
	if !ok {
		return
	}
	if b, ok := raw.(bool); ok {
		target[desktopKey] = b
		target[mobileKey] = b
		return
	}
	if m, ok := raw.(map[string]any); ok {
		if d, ok := m["desktop"].(bool); ok {
			target[desktopKey] = d
		}
		if mb, ok := m["mobile"].(bool); ok {
			target[mobileKey] = mb
		}
	}
}

func normalizeWidgetsPatch(items []any) []any {
	out := make([]any, 0, len(items))
	for _, raw := range items {
		m, ok := raw.(map[string]any)
		if !ok {
			out = append(out, raw)
			continue
		}
		w := copyMap(m)
		if typ, ok := w["type"].(string); ok {
			switch typ {
			case "siteInfo":
				w["type"] = "site_info"
			case "sidebarToc":
				w["type"] = "sidebar_toc"
			}
		}
		if show, ok := w["showOnPostPage"].(bool); ok {
			w["hideOnPostPage"] = !show
		}
		if specific, ok := w["specificConfig"].(map[string]any); ok {
			if ct, ok := specific["collapseThreshold"]; ok {
				if _, exists := w["collapseThreshold"]; !exists {
					w["collapseThreshold"] = ct
				}
			}
		}
		out = append(out, w)
	}
	return out
}

// normalizeModulePatch 将 Firefly 文档中的嵌套写法转换为模块的规范扁平存储键，
// 同时兼容已有扁平字段直接写入。返回新 map，不修改调用方的输入。
func normalizeModulePatch(key string, patch map[string]any) map[string]any {
	out := copyMap(patch)
	switch key {
	case "site":
		if s, ok := out["keywords"].(string); ok {
			parts := []any{}
			for _, p := range strings.Split(s, ",") {
				if p = strings.TrimSpace(p); p != "" {
					parts = append(parts, p)
				}
			}
			out["keywords"] = parts
		}
	case "navbar":
		if logo, ok := out["logo"].(map[string]any); ok {
			typ, _ := logo["type"].(string)
			val, _ := logo["value"].(string)
			if typ == "" {
				typ = "image"
			}
			if typ == "icon" {
				out["logo"] = val
			} else {
				out["logo"] = val
			}
			out["logoType"] = typ
			if vd, ok := logo["valueDark"].(string); ok {
				out["logoDark"] = vd
			}
			if alt, ok := logo["alt"].(string); ok {
				out["logoAlt"] = alt
			}
		}
	case "comment":
		provider, _ := out["provider"].(string)
		typ, _ := out["type"].(string)
		if provider == "" && typ != "" {
			provider = typ
			out["provider"] = provider
		}
		if provider != "" {
			out["type"] = provider
		}
	case "backgroundWallpaper":
		if src, ok := out["src"].(map[string]any); ok {
			delete(out, "src")
			if _, exists := out["desktop"]; !exists {
				if v, ok := toAnySlice(src["desktop"]); ok {
					out["desktop"] = v
				}
			}
			if _, exists := out["mobile"]; !exists {
				if v, ok := toAnySlice(src["mobile"]); ok {
					out["mobile"] = v
				}
			}
			if _, exists := out["playerUrl"]; !exists {
				if v, ok := toAnySlice(src["playerUrl"]); ok {
					out["playerUrl"] = v
				}
			}
		}
		if v, ok := toAnySlice(out["playerUrl"]); ok {
			out["playerUrl"] = v
		}
		if common, ok := out["common"].(map[string]any); ok {
			delete(out, "common")
			if v, ok := common["dimOpacity"]; ok {
				out["dimOpacity"] = v
			}
			if v, ok := common["playerMode"]; ok {
				out["playerMode"] = v
			}
			if ht, ok := common["homeText"].(map[string]any); ok {
				if v, ok := ht["enable"]; ok {
					out["homeTextEnable"] = v
				}
				if v, ok := ht["title"]; ok {
					out["title"] = v
				}
				if v, ok := ht["titleSize"]; ok {
					out["titleSize"] = v
				}
				if v, ok := toAnySlice(ht["subtitle"]); ok {
					out["subtitles"] = v
				}
				if v, ok := ht["subtitleSize"]; ok {
					out["subtitleSize"] = v
				}
				if v, ok := ht["linksEnable"]; ok {
					out["linksEnable"] = v
				}
				if v, ok := ht["links"]; ok {
					out["links"] = v
				}
				if tw, ok := ht["typewriter"].(map[string]any); ok {
					if v, ok := tw["enable"]; ok {
						out["typewriter"] = v
					}
					if v, ok := tw["speed"]; ok {
						out["typewriterSpeed"] = v
					}
					if v, ok := tw["deleteSpeed"]; ok {
						out["typewriterDeleteSpeed"] = v
					}
					if v, ok := tw["pauseTime"]; ok {
						out["typewriterPauseTime"] = v
					}
				}
			}
			if car, ok := common["carousel"].(map[string]any); ok {
				if v, ok := car["enable"]; ok {
					out["carouselEnable"] = v
				}
				if v, ok := car["interval"]; ok {
					out["interval"] = v
				}
				if v, ok := car["transitionEffect"]; ok {
					out["transition"] = v
				}
			}
			if wv, ok := common["waves"].(map[string]any); ok {
				liftIntOrMapBool(wv, out, "wavesDesktop", "wavesMobile")
			}
			if gr, ok := common["gradient"].(map[string]any); ok {
				liftIntOrMapBool(gr, out, "gradientDesktop", "gradientMobile")
				if v, ok := gr["height"]; ok {
					out["gradientHeight"] = v
				}
			}
		}
		if banner, ok := out["banner"].(map[string]any); ok {
			delete(out, "banner")
			if v, ok := banner["position"]; ok {
				out["position"] = v
			}
			if pi, ok := banner["postInfo"].(map[string]any); ok {
				if v, ok := pi["mode"]; ok {
					out["postInfoMode"] = v
				}
			}
			if nb, ok := banner["navbar"].(map[string]any); ok {
				if v, ok := nb["transparentMode"]; ok {
					out["navbarTransparentMode"] = v
				}
				if v, ok := nb["blur"]; ok {
					out["navbarBlur"] = v
				}
			}
		}
		if fs, ok := out["fullscreen"].(map[string]any); ok {
			delete(out, "fullscreen")
			if v, ok := fs["layout"]; ok {
				out["fullscreenLayout"] = v
			}
			if v, ok := fs["position"]; ok {
				out["fullscreenPosition"] = v
			}
			if nb, ok := fs["navbar"].(map[string]any); ok {
				if v, ok := nb["transparentMode"]; ok {
					out["fullscreenTransparentMode"] = v
				}
				if v, ok := nb["blur"]; ok {
					out["fullscreenBlur"] = v
				}
			}
			if br, ok := fs["blurRamp"].(map[string]any); ok {
				liftIntOrMapBool(br, out, "blurRampDesktop", "blurRampMobile")
			}
		}
		if ov, ok := out["overlay"].(map[string]any); ok {
			delete(out, "overlay")
			if v, ok := ov["zIndex"]; ok {
				out["overlayZIndex"] = v
			}
			if v, ok := ov["opacity"]; ok {
				out["overlayOpacity"] = v
			}
			if v, ok := ov["blur"]; ok {
				out["overlayBlur"] = v
			}
			if v, ok := ov["cardOpacity"]; ok {
				out["overlayCardOpacity"] = v
			}
		}
	case "displaySettings":
		if postList, ok := out["postList"].(map[string]any); ok {
			pl := copyMap(postList)
			if meta, ok := pl["meta"].(map[string]any); ok {
				delete(pl, "meta")
				for from, to := range map[string]string{
					"showPublished": "showPublished", "showCategory": "showCategory", "showTags": "showTags",
					"tagCount": "tagCount", "showWords": "metaShowWords", "showReadingTime": "showReadingTime",
				} {
					if v, exists := meta[from]; exists {
						pl[to] = v
					}
				}
			}
			if stats, ok := pl["stats"].(map[string]any); ok {
				delete(pl, "stats")
				if v, exists := stats["showPublished"]; exists {
					pl["statsShowPublished"] = v
				}
				if v, exists := stats["showWords"]; exists {
					pl["showWords"] = v
				}
				if v, exists := stats["showReadingTime"]; exists {
					pl["showReadingTime"] = v
				}
			}
			if grid, ok := pl["grid"].(map[string]any); ok {
				delete(pl, "grid")
				for _, k := range []string{"masonry", "columnWidth", "coverFullWidth"} {
					if v, exists := grid[k]; exists {
						pl[k] = v
					}
				}
			}
			out["postList"] = pl
		}
		if panel, ok := out["panel"].(map[string]any); ok {
			p := copyMap(panel)
			if sw, exists := p["overlaySwitchable"]; exists {
				delete(p, "overlaySwitchable")
				if b, ok := sw.(bool); ok {
					p["overlayOpacitySwitchable"] = b
					p["overlayBlurSwitchable"] = b
					p["overlayCardOpacitySwitchable"] = b
				} else if m, ok := sw.(map[string]any); ok {
					if v, ok := m["opacity"].(bool); ok {
						p["overlayOpacitySwitchable"] = v
					}
					if v, ok := m["blur"].(bool); ok {
						p["overlayBlurSwitchable"] = v
					}
					if v, ok := m["cardOpacity"].(bool); ok {
						p["overlayCardOpacitySwitchable"] = v
					}
				}
			}
			out["panel"] = p
		}
	case "sidebar":
		for _, field := range []string{"left", "right", "mobile", "components"} {
			if list, ok := out[field].([]any); ok {
				out[field] = normalizeWidgetsPatch(list)
			}
		}
	case "font":
		if s, ok := out["selected"].(string); ok && strings.TrimSpace(s) != "" {
			out["selected"] = []any{s}
		}
	case "musicPlayer":
		if local, ok := out["local"].(map[string]any); ok {
			if pl, ok := local["playlist"]; ok {
				if _, exists := out["localPlaylist"]; !exists {
					out["localPlaylist"] = pl
				}
			}
		} else if pl, ok := out["localPlaylist"]; ok {
			if _, exists := out["local"]; !exists {
				out["local"] = map[string]any{"playlist": pl}
			} else if m, ok := out["local"].(map[string]any); ok {
				lc := copyMap(m)
				lc["playlist"] = pl
				out["local"] = lc
			}
		}
	}
	return out
}
