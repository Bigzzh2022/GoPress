import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { RotateCcw, Settings2, X } from 'lucide-react';
import type { SiteSettings, ThemeConfig } from '../../types';
import { SiteConfigProvider, useSiteConfig } from '../../config/site-context';

const STORAGE_KEY = 'firefly-visitor-display-overrides';

export interface VisitorOverrides {
  hue?: number;
  layout?: 'list' | 'grid';
  cardBorder?: boolean;
  cardFollowTheme?: boolean;
  wallpaperMode?: 'banner' | 'fullscreen' | 'overlay' | 'none';
  fullscreenLayout?: 'classic' | 'hero';
  waves?: boolean;
  gradient?: boolean;
  bannerTitle?: boolean;
  carousel?: boolean;
  overlayOpacity?: number;
  overlayBlur?: number;
  overlayCardOpacity?: number;
  sakura?: boolean;
}

interface VisitorDisplayContextValue {
  open: boolean;
  setOpen: (v: boolean) => void;
  config: ThemeConfig['display_panel'];
  overrides: VisitorOverrides;
  update: (patch: Partial<VisitorOverrides>) => void;
  reset: () => void;
}

const VisitorDisplayContext = createContext<VisitorDisplayContextValue>({
  open: false, setOpen: () => {}, config: { ...({} as ThemeConfig['display_panel']) },
  overrides: {}, update: () => {}, reset: () => {},
});

function readStoredOverrides(): VisitorOverrides {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as VisitorOverrides) : {};
  } catch {
    return {};
  }
}

function applyVisitorOverrides(theme: ThemeConfig, ov: VisitorOverrides): ThemeConfig {
  const p = theme.display_panel;
  const next: ThemeConfig = { ...theme, post_list: { ...theme.post_list }, banner: { ...theme.banner }, sakura: { ...theme.sakura } };
  if (p.themeColorSwitchable && typeof ov.hue === 'number') next.theme_hue = ov.hue;
  if (p.layoutSwitchable && (ov.layout === 'list' || ov.layout === 'grid')) next.post_list.mode = ov.layout;
  if (p.cardBorderSwitchable && typeof ov.cardBorder === 'boolean') next.card_border = ov.cardBorder;
  if (p.cardFollowThemeSwitchable && typeof ov.cardFollowTheme === 'boolean') next.card_follow_theme = ov.cardFollowTheme;
  if (p.wallpaperModeSwitchable && ov.wallpaperMode) {
    next.banner.mode = ov.wallpaperMode;
    next.banner.enable = ov.wallpaperMode !== 'none';
  }
  if (p.fullscreenLayoutSwitchable && (ov.fullscreenLayout === 'classic' || ov.fullscreenLayout === 'hero')) {
    next.banner.fullscreen_layout = ov.fullscreenLayout;
  }
  if (p.wavesSwitchable && typeof ov.waves === 'boolean') {
    next.banner.waves_desktop = ov.waves;
    next.banner.waves_mobile = ov.waves;
  }
  if (p.gradientSwitchable && typeof ov.gradient === 'boolean') {
    next.banner.gradient_desktop = ov.gradient;
    next.banner.gradient_mobile = ov.gradient;
  }
  // 标题与轮播需同时满足站长配置已启用（与文档「需同时启用 homeText.enable」一致）。
  if (p.bannerTitleSwitchable && typeof ov.bannerTitle === 'boolean' && !ov.bannerTitle) {
    next.banner.home_text_enable = false;
  }
  if (p.bannerCarouselSwitchable && typeof ov.carousel === 'boolean') {
    next.banner.carousel_enable = ov.carousel;
  }
  const mode = next.banner.mode;
  if (mode === 'overlay' && p.overlayOpacitySwitchable && typeof ov.overlayOpacity === 'number') {
    next.banner.overlay_opacity = Math.min(1, Math.max(0, ov.overlayOpacity));
  }
  if ((mode === 'overlay' || mode === 'fullscreen') && p.overlayBlurSwitchable && typeof ov.overlayBlur === 'number') {
    next.banner.overlay_blur = Math.min(60, Math.max(0, ov.overlayBlur));
  }
  if ((mode === 'overlay' || mode === 'fullscreen') && p.overlayCardOpacitySwitchable && typeof ov.overlayCardOpacity === 'number') {
    next.banner.overlay_card_opacity = Math.min(1, Math.max(0, ov.overlayCardOpacity));
  }
  if (p.sakuraSwitchable && typeof ov.sakura === 'boolean') {
    next.sakura.enable = theme.sakura.enable && ov.sakura;
  }
  return next;
}

export function useVisitorDisplay() {
  return useContext(VisitorDisplayContext);
}

export function VisitorDisplayProvider({ settings, children }: { settings?: SiteSettings; children: ReactNode }) {
  const outer = useSiteConfig();
  const baseTheme = settings?.theme;
  const [open, setOpen] = useState(false);
  const [overrides, setOverrides] = useState<VisitorOverrides>(readStoredOverrides);

  const update = (patch: Partial<VisitorOverrides>) => {
    setOverrides((prev) => {
      const next = { ...prev, ...patch };
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* 隐私模式忽略 */ }
      return next;
    });
  };
  const reset = () => {
    setOverrides({});
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  };

  // 文档规则：总开关 enable=false 时完全不生效访客覆盖，直接使用站点默认配置。
  const mergedTheme = useMemo(() => {
    if (!baseTheme) return undefined;
    if (!baseTheme.display_panel.enable) return baseTheme;
    return applyVisitorOverrides(baseTheme, overrides);
  }, [baseTheme, overrides]);

  const effectiveSettings = useMemo<SiteSettings | undefined>(() => {
    if (!settings || !mergedTheme) return settings;
    return { ...settings, theme: mergedTheme };
  }, [settings, mergedTheme]);

  const ctx = useMemo<VisitorDisplayContextValue>(() => ({
    open,
    setOpen,
    config: baseTheme?.display_panel ?? ({ enable: false } as ThemeConfig['display_panel']),
    overrides: baseTheme?.display_panel.enable ? overrides : {},
    update,
    reset,
  }), [open, baseTheme, overrides, baseTheme?.display_panel]);

  return (
    <VisitorDisplayContext.Provider value={ctx}>
      <SiteConfigProvider settings={effectiveSettings} profile={outer.profile} ready={outer.ready} resolvedMode={outer.resolvedMode}>
        {children}
      </SiteConfigProvider>
    </VisitorDisplayContext.Provider>
  );
}

export function DisplayPanel() {
  const { open, setOpen, config, update, reset } = useVisitorDisplay();
  const { theme, resolvedMode } = useSiteConfig();
  const [tab, setTab] = useState<'appearance' | 'wallpaper' | 'effects'>('appearance');

  if (!config.enable || !open) return null;

  const appearanceItems: ReactNode[] = [];
  if (config.themeColorSwitchable) {
    appearanceItems.push(
      <div className="ff-panel-row" key="hue">
        <label htmlFor="ff-panel-hue">主题色相（{theme.theme_hue}）</label>
        <input
          id="ff-panel-hue" type="range" min={0} max={360} value={theme.theme_hue}
          onChange={(e) => update({ hue: Number(e.target.value) })}
        />
        <div className="ff-panel-hue-presets">
          {[0, 165, 200, 250, 290, 345].map((h) => (
            <button
              type="button" key={h} aria-label={`主题色 ${h}`}
              className="ff-hue-dot" style={{ background: `hsl(${h}, 65%, 55%)` }}
              onClick={() => update({ hue: h })}
            />
          ))}
        </div>
      </div>,
    );
  }
  if (config.layoutSwitchable) {
    appearanceItems.push(
      <div className="ff-panel-row" key="layout">
        <span>文章列表布局</span>
        <div className="ff-panel-btn-group">
          <button type="button" className={theme.post_list.mode === 'list' ? 'is-active' : ''} onClick={() => update({ layout: 'list' })}>列表</button>
          <button type="button" className={theme.post_list.mode === 'grid' ? 'is-active' : ''} onClick={() => update({ layout: 'grid' })}>网格</button>
        </div>
      </div>,
    );
  }
  if (config.cardBorderSwitchable) {
    appearanceItems.push(
      <label className="ff-panel-row is-switch" key="border">
        <span>卡片边框和阴影</span>
        <input type="checkbox" checked={theme.card_border} onChange={(e) => update({ cardBorder: e.target.checked })} />
      </label>,
    );
  }
  if (config.cardFollowThemeSwitchable) {
    appearanceItems.push(
      <label className="ff-panel-row is-switch" key="follow">
        <span>卡片跟随主题色</span>
        <input type="checkbox" checked={theme.card_follow_theme} onChange={(e) => update({ cardFollowTheme: e.target.checked })} />
      </label>,
    );
  }

  const wallpaperItems: ReactNode[] = [];
  if (config.wallpaperModeSwitchable) {
    wallpaperItems.push(
      <div className="ff-panel-row" key="mode">
        <span>壁纸模式</span>
        <div className="ff-panel-btn-group">
          {([['banner', '横幅'], ['fullscreen', '全屏'], ['overlay', '覆盖透明'], ['none', '纯色']] as const).map(([v, label]) => (
            <button type="button" key={v} className={theme.banner.mode === v ? 'is-active' : ''} onClick={() => update({ wallpaperMode: v })}>{label}</button>
          ))}
        </div>
      </div>,
    );
  }
  const mode = theme.banner.mode;
  if (mode === 'fullscreen' && config.fullscreenLayoutSwitchable) {
    wallpaperItems.push(
      <div className="ff-panel-row" key="fslayout">
        <span>全屏布局</span>
        <div className="ff-panel-btn-group">
          <button type="button" className={theme.banner.fullscreen_layout === 'classic' ? 'is-active' : ''} onClick={() => update({ fullscreenLayout: 'classic' })}>classic 文档流</button>
          <button type="button" className={theme.banner.fullscreen_layout === 'hero' ? 'is-active' : ''} onClick={() => update({ fullscreenLayout: 'hero' })}>hero 首屏</button>
        </div>
      </div>,
    );
  }
  const wavesAllowed = (mode === 'banner' || (mode === 'fullscreen' && theme.banner.fullscreen_layout === 'classic')) && config.wavesSwitchable;
  if (wavesAllowed) {
    wallpaperItems.push(
      <label className="ff-panel-row is-switch" key="waves">
        <span>水波纹动画</span>
        <input type="checkbox" checked={theme.banner.waves_desktop} onChange={(e) => update({ waves: e.target.checked })} />
      </label>,
    );
  }
  if ((mode === 'banner' || (mode === 'fullscreen' && theme.banner.fullscreen_layout === 'classic')) && config.gradientSwitchable && !theme.banner.waves_desktop) {
    wallpaperItems.push(
      <label className="ff-panel-row is-switch" key="gradient">
        <span>底部渐变过渡</span>
        <input type="checkbox" checked={theme.banner.gradient_desktop} onChange={(e) => update({ gradient: e.target.checked })} />
      </label>,
    );
  }
  if ((mode === 'banner' || mode === 'fullscreen') && config.bannerTitleSwitchable) {
    wallpaperItems.push(
      <label className="ff-panel-row is-switch" key="btitle">
        <span>显示横幅标题</span>
        <input type="checkbox" checked={theme.banner.home_text_enable} onChange={(e) => update({ bannerTitle: e.target.checked })} />
      </label>,
    );
  }
  if ((mode === 'banner' || mode === 'fullscreen') && config.bannerCarouselSwitchable) {
    wallpaperItems.push(
      <label className="ff-panel-row is-switch" key="carousel">
        <span>壁纸轮播</span>
        <input type="checkbox" checked={theme.banner.carousel_enable} onChange={(e) => update({ carousel: e.target.checked })} />
      </label>,
    );
  }
  if (mode === 'overlay' && config.overlayOpacitySwitchable) {
    wallpaperItems.push(
      <div className="ff-panel-row" key="opacity">
        <label htmlFor="ff-ov-opacity">背景不透明度（{Math.round(theme.banner.overlay_opacity * 100)}%）</label>
        <input id="ff-ov-opacity" type="range" min={0} max={1} step={0.05} value={theme.banner.overlay_opacity} onChange={(e) => update({ overlayOpacity: Number(e.target.value) })} />
      </div>,
    );
  }
  const blurRampEnabled = resolvedMode ? (theme.banner.blur_ramp_desktop || theme.banner.blur_ramp_mobile) : true;
  if ((mode === 'overlay' || (mode === 'fullscreen' && theme.banner.fullscreen_layout === 'hero' && blurRampEnabled)) && config.overlayBlurSwitchable) {
    wallpaperItems.push(
      <div className="ff-panel-row" key="blur">
        <label htmlFor="ff-ov-blur">背景模糊度（{theme.banner.overlay_blur}px）</label>
        <input id="ff-ov-blur" type="range" min={0} max={40} step={1} value={theme.banner.overlay_blur} onChange={(e) => update({ overlayBlur: Number(e.target.value) })} />
      </div>,
    );
  }
  if ((mode === 'overlay' || mode === 'fullscreen') && config.overlayCardOpacitySwitchable) {
    wallpaperItems.push(
      <div className="ff-panel-row" key="cardop">
        <label htmlFor="ff-ov-card">卡片不透明度（{Math.round(theme.banner.overlay_card_opacity * 100)}%）</label>
        <input id="ff-ov-card" type="range" min={0.1} max={1} step={0.05} value={theme.banner.overlay_card_opacity} onChange={(e) => update({ overlayCardOpacity: Number(e.target.value) })} />
      </div>,
    );
  }

  const effectItems: ReactNode[] = [];
  if (config.sakuraSwitchable) {
    effectItems.push(
      <label className="ff-panel-row is-switch" key="sakura">
        <span>樱花飘落特效</span>
        <input type="checkbox" checked={theme.sakura.enable} onChange={(e) => update({ sakura: e.target.checked })} />
      </label>,
    );
  }

  const tabs = [
    { key: 'appearance' as const, label: '外观', items: appearanceItems },
    { key: 'wallpaper' as const, label: '壁纸', items: wallpaperItems },
    { key: 'effects' as const, label: '特效', items: effectItems },
  ].filter((t) => t.items.length > 0);

  if (!tabs.length) return null;
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0].key;
  const currentItems = tabs.find((t) => t.key === activeTab)?.items ?? [];

  return (
    <aside className="ff-display-panel" aria-label="显示设置面板">
      <div className="ff-display-panel-head">
        <span><Settings2 size={16} /> 显示设置</span>
        <div>
          <button type="button" className="ff-icon-btn" aria-label="恢复默认显示设置" title="恢复站长默认" onClick={reset}><RotateCcw size={15} /></button>
          <button type="button" className="ff-icon-btn" aria-label="关闭显示设置面板" onClick={() => setOpen(false)}><X size={16} /></button>
        </div>
      </div>
      {tabs.length > 1 && (
        <div className="ff-display-panel-tabs" role="tablist">
          {tabs.map((t) => (
            <button type="button" role="tab" aria-selected={activeTab === t.key} key={t.key} className={activeTab === t.key ? 'is-active' : ''} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div className="ff-display-panel-body">{currentItems}</div>
    </aside>
  );
}
