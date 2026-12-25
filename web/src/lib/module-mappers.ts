import type {
  AnalyticsModuleConfig,
  BooknavGroup,
  CodeBlockModuleConfig,
  CoverImageModuleConfig,
  DisplayPanelConfig,
  FontDefinition,
  FontModuleConfig,
  ImmersiveReadingConfig,
  Live2DMenuItem,
  Live2DModelItem,
  Live2DModuleConfig,
  MermaidModuleConfig,
  MusicModuleConfig,
  PageModulesConfig,
  PlantUmlModuleConfig,
  SakuraModuleConfig,
  SpineModuleConfig,
  ThemeConfig,
  ThemeNavLink,
  ThemeWidget,
  ThemeWidgetType,
} from '../types';

export function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
export function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
export function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
export function stringArray(value: unknown, fallback: string[] = []): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [...fallback];
}
export function asEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

// ---------------- 导航与小组件 ----------------

export function mapNavLinks(value: unknown, fallback: ThemeNavLink[]): ThemeNavLink[] {
  if (!Array.isArray(value)) return fallback.map((item) => ({ ...item }));
  return value.map(asObject).map((link) => {
    const item: ThemeNavLink = {
      name: asString(link.name, '链接'),
      url: asString(link.url, '/'),
      icon: asString(link.icon, 'link'),
      external: asBoolean(link.external, /^https?:\/\//.test(asString(link.url))),
    };
    if (typeof link.pageKey === 'string' && link.pageKey) item.pageKey = link.pageKey;
    if (Array.isArray(link.children) && link.children.length > 0) {
      item.children = mapNavLinks(link.children, []);
    }
    return item;
  });
}

export function serializeNavLink(link: ThemeNavLink): Record<string, unknown> {
  const result: Record<string, unknown> = {
    name: link.name.trim(),
    url: link.url.trim() || '#',
    icon: link.icon || 'link',
    external: Boolean(link.external),
  };
  if (link.pageKey) result.pageKey = link.pageKey;
  if (link.children && link.children.length > 0) {
    result.children = link.children.map(serializeNavLink);
  }
  return result;
}

export const widgetTypes: ThemeWidgetType[] = [
  'profile', 'announcement', 'categories', 'tags', 'stats', 'site_info',
  'music', 'calendar', 'sidebar_toc', 'advertisement', 'dynamic',
];

function normalizeWidgetType(raw: unknown): ThemeWidgetType | null {
  if (typeof raw !== 'string') return null;
  if (raw === 'siteInfo') return 'site_info';
  if (raw === 'sidebarToc') return 'sidebar_toc';
  return (widgetTypes as string[]).includes(raw) ? (raw as ThemeWidgetType) : null;
}

export function defaultSpecificConfig(type: ThemeWidgetType): Record<string, unknown> {
  switch (type) {
    case 'calendar':
      return { calendar: { showHeatmap: true } };
    case 'site_info':
      return { siteInfo: { unknownBuildPlatform: 'Unknown CI' } };
    case 'advertisement':
      return {
        ad: {
          title: '', content: '',
          image: { src: '', alt: '', link: '', external: false },
          link: { text: '', url: '', external: false },
          closable: false, displayCount: -1, expireDate: '',
          padding: { all: '1rem', top: '', right: '', bottom: '', left: '' },
        },
      };
    default:
      return {};
  }
}

export function createDefaultWidget(type: ThemeWidgetType): ThemeWidget {
  const isToc = type === 'sidebar_toc';
  return {
    type,
    enable: true,
    collapse_threshold: type === 'categories' ? 5 : type === 'tags' ? 10 : 0,
    hide_on_post_page: false,
    show_on_post_page: true,
    position: type === 'profile' ? 'top' : 'sticky',
    hide_on_non_post_page: isToc,
    show_title: true,
    specific_config: defaultSpecificConfig(type),
  };
}

export function mapWidgets(value: unknown, fallback: ThemeWidget[]): ThemeWidget[] {
  if (!Array.isArray(value)) return fallback.map((item) => ({ ...item, specific_config: { ...(item.specific_config ?? {}) } }));
  const result: ThemeWidget[] = [];
  for (const entry of value) {
    const item = asObject(entry);
    const type = normalizeWidgetType(item.type);
    if (!type) continue;
    const showOnPost = typeof item.showOnPostPage === 'boolean'
      ? item.showOnPostPage
      : !asBoolean(item.hideOnPostPage, false);
    const specific = asObject(item.specificConfig);
    const collapse = typeof item.collapseThreshold === 'number'
      ? item.collapseThreshold
      : asNumber(specific.collapseThreshold, 0);
    result.push({
      type,
      enable: asBoolean(item.enable, true),
      collapse_threshold: collapse,
      hide_on_post_page: !showOnPost,
      show_on_post_page: showOnPost,
      position: asEnum(item.position, ['top', 'sticky'] as const, 'sticky'),
      hide_on_non_post_page: asBoolean(item.hideOnNonPostPage, type === 'sidebar_toc'),
      show_title: asBoolean(item.showTitle, true),
      specific_config: { ...specific },
    });
  }
  return result;
}

export function serializeWidget(widget: ThemeWidget): Record<string, unknown> {
  const showOnPost = widget.show_on_post_page ?? !widget.hide_on_post_page;
  const specific = { ...(widget.specific_config ?? {}) };
  return {
    type: widget.type,
    enable: Boolean(widget.enable),
    position: widget.position ?? 'sticky',
    showOnPostPage: showOnPost,
    hideOnPostPage: !showOnPost,
    hideOnNonPostPage: Boolean(widget.hide_on_non_post_page),
    showTitle: widget.show_title ?? true,
    collapseThreshold: widget.collapse_threshold ?? 0,
    specificConfig: specific,
  };
}

// ---------------- 字体 ----------------

export const builtinFontDefinitions: FontDefinition[] = [
  { name: 'Inter', cssVariable: '--font-inter', provider: 'fontsource', weights: ['400', '500', '700'], styles: ['normal'], subsets: ['latin'], fallbacks: ['sans-serif'] },
  { name: 'JetBrains Mono', cssVariable: '--font-jetbrains-mono', provider: 'fontsource', weights: ['400', '700'], styles: ['normal'], subsets: ['latin'], fallbacks: ['monospace'] },
  { name: 'Zen Maru Gothic', cssVariable: '--font-zen-maru-gothic', provider: 'google', weights: ['400', '700'], styles: ['normal'], subsets: ['japanese'], fallbacks: ['sans-serif'] },
  { name: 'Noto Sans SC', cssVariable: '--font-noto-sans-sc', provider: 'google', weights: ['400', '700'], styles: ['normal'], subsets: ['chinese-simplified'], fallbacks: ['sans-serif'] },
];

export function defaultFontModule(): FontModuleConfig {
  return {
    enable: true, family: '', selected: ['system'],
    bannerTitleFont: '', bannerSubtitleFont: '', navbarTitleFont: '', codeFont: '', fontsList: [],
  };
}

export function adaptFontModule(raw: unknown): FontModuleConfig {
  const d = defaultFontModule();
  const m = asObject(raw);
  const fontsList: FontDefinition[] = asArray(m.fontsList).map(asObject).flatMap((f) => {
    if (typeof f.name !== 'string' || typeof f.cssVariable !== 'string') return [];
    return [{
      name: f.name,
      cssVariable: f.cssVariable,
      provider: asString(f.provider, 'google'),
      weights: stringArray(f.weights, ['400', '700']),
      styles: stringArray(f.styles, ['normal']),
      subsets: stringArray(f.subsets),
      fallbacks: stringArray(f.fallbacks, ['sans-serif']),
      ...(typeof f.display === 'string' && f.display ? { display: f.display } : {}),
      ...(typeof f.src === 'string' && f.src ? { src: f.src } : {}),
    }];
  });
  const selected = Array.isArray(m.selected)
    ? stringArray(m.selected)
    : typeof m.selected === 'string' && m.selected ? [m.selected] : [...d.selected];
  return {
    enable: asBoolean(m.enable, d.enable),
    family: asString(m.family, d.family),
    selected,
    bannerTitleFont: asString(m.bannerTitleFont, ''),
    bannerSubtitleFont: asString(m.bannerSubtitleFont, ''),
    navbarTitleFont: asString(m.navbarTitleFont, ''),
    codeFont: asString(m.codeFont, ''),
    fontsList,
  };
}

// ---------------- 代码块 ----------------

export function defaultCodeBlockModule(): CodeBlockModuleConfig {
  return {
    darkTheme: 'one-dark-pro', lightTheme: 'one-light',
    pluginCollapsible: { enable: true, lineThreshold: 15, previewLines: 8, defaultCollapsed: true },
    pluginLanguageBadge: { enable: false },
    pluginLanguageLogo: { enable: false, color: 'mono', excludedLangs: [] },
  };
}

export function adaptCodeBlockModule(raw: unknown): CodeBlockModuleConfig {
  const d = defaultCodeBlockModule();
  const m = asObject(raw);
  const pc = asObject(m.pluginCollapsible);
  const plb = asObject(m.pluginLanguageBadge);
  const pll = asObject(m.pluginLanguageLogo);
  return {
    darkTheme: asString(m.darkTheme, typeof m.theme === 'string' ? m.theme : d.darkTheme),
    lightTheme: asString(m.lightTheme, d.lightTheme),
    pluginCollapsible: {
      enable: asBoolean(pc.enable, d.pluginCollapsible.enable),
      lineThreshold: asNumber(pc.lineThreshold, d.pluginCollapsible.lineThreshold),
      previewLines: asNumber(pc.previewLines, d.pluginCollapsible.previewLines),
      defaultCollapsed: asBoolean(pc.defaultCollapsed, d.pluginCollapsible.defaultCollapsed),
    },
    pluginLanguageBadge: { enable: asBoolean(plb.enable, false) },
    pluginLanguageLogo: {
      enable: asBoolean(pll.enable, false),
      color: asString(pll.color, 'mono') || 'mono',
      excludedLangs: stringArray(pll.excludedLangs),
    },
  };
}

// ---------------- 封面图片 ----------------

export function defaultCoverImageModule(): CoverImageModuleConfig {
  return {
    enableInPost: true, enableInPostOverlay: true, showLoading: false,
    randomCoverImage: { enable: false, apis: [], fallback: '' },
  };
}

export function adaptCoverImageModule(raw: unknown): CoverImageModuleConfig {
  const d = defaultCoverImageModule();
  const m = asObject(raw);
  const rc = asObject(m.randomCoverImage);
  return {
    enableInPost: asBoolean(m.enableInPost, true),
    enableInPostOverlay: asBoolean(m.enableInPostOverlay, true),
    showLoading: asBoolean(m.showLoading, false),
    randomCoverImage: {
      enable: asBoolean(rc.enable, false),
      apis: stringArray(rc.apis),
      fallback: asString(rc.fallback),
    },
  };
}

// ---------------- 音乐播放器 ----------------

export function defaultMusicModule(): MusicModuleConfig {
  return {
    showInNavbar: true, showInSidebar: true, mode: 'meting', volume: 0.7, playMode: 'list',
    showLyrics: true, autoplay: false,
    meting: {
      api: 'https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r',
      server: 'netease', type: 'playlist', id: '', auth: '', fallbackApis: [],
    },
    local: { playlist: [] },
  };
}

export function adaptMusicModule(raw: unknown): MusicModuleConfig {
  const d = defaultMusicModule();
  const m = asObject(raw);
  const met = asObject(m.meting);
  const local = asObject(m.local);
  const playlistRaw = Array.isArray(local.playlist) && local.playlist.length > 0 ? local.playlist : asArray(m.localPlaylist);
  return {
    showInNavbar: asBoolean(m.showInNavbar, true),
    showInSidebar: asBoolean(m.showInSidebar, true),
    mode: asEnum(m.mode, ['meting', 'local'] as const, 'meting'),
    volume: Math.min(1, Math.max(0, asNumber(m.volume, 0.7))),
    playMode: asEnum(m.playMode, ['list', 'one', 'random'] as const, 'list'),
    showLyrics: asBoolean(m.showLyrics, true),
    autoplay: asBoolean(m.autoplay, false),
    meting: {
      api: asString(met.api, d.meting.api),
      server: asString(met.server, 'netease'),
      type: asString(met.type, 'playlist'),
      id: asString(met.id, ''),
      auth: asString(met.auth, ''),
      fallbackApis: stringArray(met.fallbackApis),
    },
    local: {
      playlist: playlistRaw.map(asObject).map((t) => ({
        name: asString(t.name, '未命名'),
        artist: asString(t.artist, '未知艺术家'),
        url: asString(t.url),
        cover: asString(t.cover, asString(t.pic)),
        lrc: asString(t.lrc),
      })),
    },
  };
}

// ---------------- 樱花 / 统计 / 看板娘 ----------------

export function defaultSakuraModule(): SakuraModuleConfig {
  return {
    enable: false, sakuraNum: 21, limitTimes: -1, zIndex: 100,
    size: { min: 0.5, max: 1.1 },
    opacity: { min: 0.3, max: 0.9 },
    speed: {
      horizontal: { min: -1.7, max: -1.2 }, vertical: { min: 1.5, max: 2.2 },
      rotation: 0.03, fadeSpeed: 0.03,
    },
  };
}

export function adaptSakuraModule(raw: unknown): SakuraModuleConfig {
  const d = defaultSakuraModule();
  const m = asObject(raw);
  const size = asObject(m.size);
  const opacity = asObject(m.opacity);
  const speed = asObject(m.speed);
  const hv = asObject(speed.horizontal);
  const vv = asObject(speed.vertical);
  return {
    enable: asBoolean(m.enable, false),
    sakuraNum: asNumber(m.sakuraNum, 21),
    limitTimes: asNumber(m.limitTimes, -1),
    zIndex: asNumber(m.zIndex, 100),
    size: { min: asNumber(size.min, 0.5), max: asNumber(size.max, 1.1) },
    opacity: { min: asNumber(opacity.min, 0.3), max: asNumber(opacity.max, 0.9) },
    speed: {
      horizontal: { min: asNumber(hv.min, -1.7), max: asNumber(hv.max, -1.2) },
      vertical: { min: asNumber(vv.min, 1.5), max: asNumber(vv.max, 2.2) },
      rotation: asNumber(speed.rotation, 0.03),
      fadeSpeed: asNumber(speed.fadeSpeed, 0.03),
    },
  };
}

export function defaultAnalyticsModule(): AnalyticsModuleConfig {
  return {
    googleAnalyticsId: '', microsoftClarityId: '',
    umamiAnalytics: {
      websiteId: '', scriptUrl: 'https://cloud.umami.is/script.js', replaysScriptUrl: 'https://cloud.umami.is/recorder.js',
      trackOutboundLinks: true, collectWebVitals: false,
      replays: { enabled: false, sampleRate: 0.15, maskLevel: 'moderate', maxDuration: 300000, blockSelector: '' },
    },
    la51Analytics: { Id: '', sdkUrl: '', ck: '', autoTrack: false, hashMode: false, screenRecord: true },
  };
}

export function adaptAnalyticsModule(raw: unknown): AnalyticsModuleConfig {
  const d = defaultAnalyticsModule();
  const m = asObject(raw);
  const u = asObject(m.umamiAnalytics);
  const r = asObject(u.replays);
  const l = asObject(m.la51Analytics);
  return {
    googleAnalyticsId: asString(m.googleAnalyticsId),
    microsoftClarityId: asString(m.microsoftClarityId),
    umamiAnalytics: {
      websiteId: asString(u.websiteId),
      scriptUrl: asString(u.scriptUrl, d.umamiAnalytics.scriptUrl),
      replaysScriptUrl: asString(u.replaysScriptUrl, d.umamiAnalytics.replaysScriptUrl),
      trackOutboundLinks: asBoolean(u.trackOutboundLinks, true),
      collectWebVitals: asBoolean(u.collectWebVitals, false),
      replays: {
        enabled: asBoolean(r.enabled, false),
        sampleRate: asNumber(r.sampleRate, 0.15),
        maskLevel: asEnum(r.maskLevel, ['moderate', 'strict'] as const, 'moderate'),
        maxDuration: asNumber(r.maxDuration, 300000),
        blockSelector: asString(r.blockSelector),
      },
    },
    la51Analytics: {
      Id: asString(l.Id), sdkUrl: asString(l.sdkUrl), ck: asString(l.ck),
      autoTrack: asBoolean(l.autoTrack, false), hashMode: asBoolean(l.hashMode, false),
      screenRecord: asBoolean(l.screenRecord, true),
    },
  };
}

export function defaultLive2DModule(): Live2DModuleConfig {
  return {
    enable: false, models: [], position: 'bottom-left', size: { width: 200, height: 200 },
    primaryColor: 'rgba(96,165,250,0.9)', transitionDuration: 1500, transitionType: 'slide',
    menus: { items: [], extraItems: [], align: 'right' },
    tips: { enable: true, welcomeMessage: [], messages: [], duration: 3000, interval: 6000, offset: { x: 0, y: 0 } },
    responsive: { hideOnMobile: true, mobileBreakpoint: 768 }, zIndex: 1000,
  };
}

function adaptLive2DModelList(raw: unknown): Live2DModelItem[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  return list.map(asObject).map((m) => ({
    path: asString(m.path),
    volume: asNumber(m.volume, 0),
    scale: asNumber(m.scale, 1),
    x: asNumber(m.x, 0),
    y: asNumber(m.y, 0),
  }));
}

function adaptMenuItems(raw: unknown): Live2DMenuItem[] {
  return asArray(raw).map(asObject).map((m) => ({
    icon: asString(m.icon, 'mdi:circle'),
    label: asString(m.label, '菜单'),
    action: asString(m.action, 'home'),
  }));
}

export function adaptLive2DModule(raw: unknown): Live2DModuleConfig {
  const d = defaultLive2DModule();
  const m = asObject(raw);
  const size = m.size;
  const sizeObj = typeof size === 'number' ? { width: size, height: size } : asObject(size);
  const menus = asObject(m.menus);
  const tips = asObject(m.tips);
  const off = asObject(tips.offset);
  const resp = asObject(m.responsive);
  return {
    enable: asBoolean(m.enable, false),
    models: adaptLive2DModelList(m.model),
    position: asEnum(m.position, ['bottom-left', 'bottom-right'] as const, 'bottom-left'),
    size: { width: asNumber(sizeObj.width, 200), height: asNumber(sizeObj.height, 200) },
    primaryColor: asString(m.primaryColor, d.primaryColor),
    transitionDuration: asNumber(m.transitionDuration, 1500),
    transitionType: asEnum(m.transitionType, ['slide', 'fade'] as const, 'slide'),
    menus: {
      items: adaptMenuItems(menus.items),
      extraItems: adaptMenuItems(menus.extraItems),
      align: asEnum(menus.align, ['left', 'right'] as const, 'right'),
    },
    tips: {
      enable: asBoolean(tips.enable, true),
      welcomeMessage: stringArray(tips.welcomeMessage),
      messages: stringArray(tips.messages),
      duration: asNumber(tips.duration, 3000),
      interval: asNumber(tips.interval, 6000),
      offset: { x: asNumber(off.x, 0), y: asNumber(off.y, 0) },
    },
    responsive: {
      hideOnMobile: asBoolean(resp.hideOnMobile, true),
      mobileBreakpoint: asNumber(resp.mobileBreakpoint, 768),
    },
    zIndex: asNumber(m.zIndex, 1000),
  };
}

export function defaultSpineModule(): SpineModuleConfig {
  return {
    enable: false, model: { path: '', scale: 1, x: 0, y: 0 },
    position: { corner: 'bottom-left', offsetX: 0, offsetY: 0 },
    size: { width: 135, height: 165 },
    interactive: {
      enabled: true, clickAnimations: [], clickMessages: [],
      messageDisplayTime: 3000, idleAnimations: [], idleInterval: 8000,
    },
    responsive: { hideOnMobile: true, mobileBreakpoint: 768 },
    zIndex: 1000, opacity: 1,
  };
}

export function adaptSpineModule(raw: unknown): SpineModuleConfig {
  const d = defaultSpineModule();
  const m = asObject(raw);
  const mo = asObject(m.model);
  const pos = asObject(m.position);
  const sz = asObject(m.size);
  const inter = asObject(m.interactive);
  const resp = asObject(m.responsive);
  return {
    enable: asBoolean(m.enable, false),
    model: {
      path: asString(mo.path), scale: asNumber(mo.scale, 1), x: asNumber(mo.x, 0), y: asNumber(mo.y, 0),
    },
    position: {
      corner: asEnum(pos.corner, ['bottom-left', 'bottom-right', 'top-left', 'top-right'] as const, 'bottom-left'),
      offsetX: asNumber(pos.offsetX, 0), offsetY: asNumber(pos.offsetY, 0),
    },
    size: { width: asNumber(sz.width, 135), height: asNumber(sz.height, 165) },
    interactive: {
      enabled: asBoolean(inter.enabled, true),
      clickAnimations: stringArray(inter.clickAnimations),
      clickMessages: stringArray(inter.clickMessages),
      messageDisplayTime: asNumber(inter.messageDisplayTime, 3000),
      idleAnimations: stringArray(inter.idleAnimations),
      idleInterval: asNumber(inter.idleInterval, 8000),
    },
    responsive: {
      hideOnMobile: asBoolean(resp.hideOnMobile, true),
      mobileBreakpoint: asNumber(resp.mobileBreakpoint, 768),
    },
    zIndex: asNumber(m.zIndex, 1000),
    opacity: asNumber(m.opacity, 1),
  };
}

export function defaultDisplayPanelConfig(): DisplayPanelConfig {
  return {
    enable: false,
    themeColorSwitchable: true, layoutSwitchable: true, cardBorderSwitchable: true, cardFollowThemeSwitchable: true,
    wallpaperModeSwitchable: false, fullscreenLayoutSwitchable: true, wavesSwitchable: true, gradientSwitchable: true,
    bannerTitleSwitchable: true, bannerCarouselSwitchable: true,
    overlayOpacitySwitchable: true, overlayBlurSwitchable: true, overlayCardOpacitySwitchable: true,
    sakuraSwitchable: true,
  };
}

export function adaptDisplayPanelConfig(raw: unknown): DisplayPanelConfig {
  const d = defaultDisplayPanelConfig();
  const m = asObject(raw);
  const out = { ...d };
  (Object.keys(d) as (keyof DisplayPanelConfig)[]).forEach((k) => {
    out[k] = asBoolean(m[k], d[k]) as never;
  });
  // 兼容文档 overlaySwitchable: true | false | {opacity, blur, cardOpacity}
  const sw = m.overlaySwitchable;
  if (typeof sw === 'boolean') {
    out.overlayOpacitySwitchable = sw;
    out.overlayBlurSwitchable = sw;
    out.overlayCardOpacitySwitchable = sw;
  } else if (sw && typeof sw === 'object') {
    const so = asObject(sw);
    out.overlayOpacitySwitchable = asBoolean(so.opacity, true);
    out.overlayBlurSwitchable = asBoolean(so.blur, true);
    out.overlayCardOpacitySwitchable = asBoolean(so.cardOpacity, true);
  }
  return out;
}

export function serializeDisplayPanelConfig(p: DisplayPanelConfig): Record<string, unknown> {
  return {
    enable: p.enable,
    themeColorSwitchable: p.themeColorSwitchable,
    layoutSwitchable: p.layoutSwitchable,
    cardBorderSwitchable: p.cardBorderSwitchable,
    cardFollowThemeSwitchable: p.cardFollowThemeSwitchable,
    wallpaperModeSwitchable: p.wallpaperModeSwitchable,
    fullscreenLayoutSwitchable: p.fullscreenLayoutSwitchable,
    wavesSwitchable: p.wavesSwitchable,
    gradientSwitchable: p.gradientSwitchable,
    bannerTitleSwitchable: p.bannerTitleSwitchable,
    bannerCarouselSwitchable: p.bannerCarouselSwitchable,
    overlayOpacitySwitchable: p.overlayOpacitySwitchable,
    overlayBlurSwitchable: p.overlayBlurSwitchable,
    overlayCardOpacitySwitchable: p.overlayCardOpacitySwitchable,
    sakuraSwitchable: p.sakuraSwitchable,
  };
}

export function defaultImmersiveReading(): ImmersiveReadingConfig {
  return { enable: true, defaultOn: false, tocEnabled: true, tocPosition: 'left' };
}

export function adaptImmersiveReading(raw: unknown): ImmersiveReadingConfig {
  const d = defaultImmersiveReading();
  const m = asObject(raw);
  return {
    enable: asBoolean(m.enable, d.enable),
    defaultOn: asBoolean(m.defaultOn, d.defaultOn),
    tocEnabled: asBoolean(m.tocEnabled, d.tocEnabled),
    tocPosition: asEnum(m.tocPosition, ['left', 'right'] as const, 'left'),
  };
}

// ---------------- 页面配置模块 ----------------

export function defaultPageModules(): PageModulesConfig {
  return {
    dynamic: {
      title: '', description: '', profileUrl: '/about', showComment: true, itemsPerPage: 20,
      apiUrl: '/api/dynamic.json',
      memos: { enable: false, apiUrl: 'https://memos.example.com', parent: 'users/your-username' },
    },
    friends: {
      title: '', description: '', showCustomContent: true, customContent: '', showComment: true, randomizeSort: false,
    },
    gallery: { title: '', description: '', columnWidth: 240 },
    sponsor: {
      title: '', description: '', usage: '', showSponsorsList: true, showComment: true, showButtonInPost: true,
      methods: [], sponsors: [],
    },
    bilibili: { uid: '' },
    bangumi: {
      userId: '', mode: 'dynamic', apiUrl: 'https://api.bangumi.one', subjectBaseUrl: 'https://bangumi.one/subject/',
      categoryOrder: ['anime', 'book', 'music', 'game'], nsfw: 'off',
    },
    vndb: {
      userId: '', mode: 'static', downloadCovers: false, apiUrl: 'https://api.vndb.org/kana',
      vnBaseUrl: 'https://vndb.org/', apiToken: '', nsfw: 'blur',
    },
    mal: {
      username: '', clientId: '', apiUrl: 'https://api.myanimelist.net/v2',
      animeBaseUrl: 'https://myanimelist.net/anime/', mangaBaseUrl: 'https://myanimelist.net/manga/', nsfw: 'off',
    },
    booknav: {
      title: '', description: '', favicon: { enabled: true, api: 'https://a.favicon.im/{domain}' }, groups: [],
    },
    projects: { title: '', description: '' },
  };
}

export function adaptPageModules(configs: Record<string, unknown>): PageModulesConfig {
  const d = defaultPageModules();

  const dyn = asObject(configs.dynamic);
  const memos = asObject(dyn.memos);

  const fr = asObject(configs.friends);
  const gal = asObject(configs.gallery);
  const sp = asObject(configs.sponsor);
  const bil = asObject(configs.bilibili);
  const bg = asObject(configs.bangumi);
  const vd = asObject(configs.vndb);
  const ml = asObject(configs.mal);
  const bn = asObject(configs.booknav);
  const fav = asObject(bn.favicon);
  const pr = asObject(configs.projects);

  return {
    dynamic: {
      title: asString(dyn.title, d.dynamic.title),
      description: asString(dyn.description, d.dynamic.description),
      profileUrl: asString(dyn.profileUrl, d.dynamic.profileUrl),
      showComment: asBoolean(dyn.showComment, true),
      itemsPerPage: asNumber(dyn.itemsPerPage, 20),
      apiUrl: asString(dyn.apiUrl, d.dynamic.apiUrl) || d.dynamic.apiUrl,
      memos: {
        enable: asBoolean(memos.enable, false),
        apiUrl: asString(memos.apiUrl, d.dynamic.memos.apiUrl),
        parent: asString(memos.parent, d.dynamic.memos.parent),
      },
    },
    friends: {
      title: asString(fr.title), description: asString(fr.description),
      showCustomContent: asBoolean(fr.showCustomContent, true),
      customContent: asString(fr.customContent),
      showComment: asBoolean(fr.showComment, true),
      randomizeSort: asBoolean(fr.randomizeSort, false),
    },
    gallery: {
      title: asString(gal.title), description: asString(gal.description),
      columnWidth: asNumber(gal.columnWidth, 240),
    },
    sponsor: {
      title: asString(sp.title), description: asString(sp.description), usage: asString(sp.usage),
      showSponsorsList: asBoolean(sp.showSponsorsList, true),
      showComment: asBoolean(sp.showComment, true),
      showButtonInPost: asBoolean(sp.showButtonInPost, true),
      methods: asArray(sp.methods).map(asObject).map((m) => ({
        name: asString(m.name), icon: asString(m.icon), qrCode: asString(m.qrCode),
        link: asString(m.link), description: asString(m.description), enabled: asBoolean(m.enabled, true),
      })),
      sponsors: asArray(sp.sponsors).map(asObject).map((s) => ({
        name: asString(s.name), avatar: asString(s.avatar), amount: asString(s.amount), date: asString(s.date),
      })),
    },
    bilibili: { uid: asString(bil.uid) },
    bangumi: {
      userId: asString(bg.userId), mode: asEnum(bg.mode, ['static', 'dynamic'] as const, 'dynamic'),
      apiUrl: asString(bg.apiUrl, d.bangumi.apiUrl) || d.bangumi.apiUrl,
      subjectBaseUrl: asString(bg.subjectBaseUrl, d.bangumi.subjectBaseUrl) || d.bangumi.subjectBaseUrl,
      categoryOrder: stringArray(bg.categoryOrder, d.bangumi.categoryOrder),
      nsfw: asEnum(bg.nsfw, ['off', 'blur', 'hide'] as const, 'off'),
    },
    vndb: {
      userId: asString(vd.userId), mode: asEnum(vd.mode, ['static', 'dynamic'] as const, 'static'),
      downloadCovers: asBoolean(vd.downloadCovers, false),
      apiUrl: asString(vd.apiUrl, d.vndb.apiUrl) || d.vndb.apiUrl,
      vnBaseUrl: asString(vd.vnBaseUrl, d.vndb.vnBaseUrl) || d.vndb.vnBaseUrl,
      // 公开接口已脱敏 apiToken（空字符串）；后台表单通过 admin 设置接口拿到真值。
      apiToken: asString(vd.apiToken),
      nsfw: asEnum(vd.nsfw, ['off', 'blur', 'hide'] as const, 'blur'),
    },
    mal: {
      username: asString(ml.username), clientId: asString(ml.clientId),
      apiUrl: asString(ml.apiUrl, d.mal.apiUrl) || d.mal.apiUrl,
      animeBaseUrl: asString(ml.animeBaseUrl, d.mal.animeBaseUrl) || d.mal.animeBaseUrl,
      mangaBaseUrl: asString(ml.mangaBaseUrl, d.mal.mangaBaseUrl) || d.mal.mangaBaseUrl,
      nsfw: asEnum(ml.nsfw, ['off', 'blur', 'hide'] as const, 'off'),
    },
    booknav: {
      title: asString(bn.title), description: asString(bn.description),
      favicon: {
        enabled: asBoolean(fav.enabled, true),
        api: asString(fav.api, d.booknav.favicon.api) || d.booknav.favicon.api,
      },
      groups: asArray(bn.groups).map(asObject).map((g): BooknavGroup => ({
        id: asString(g.id), name: asString(g.name), icon: asString(g.icon), desc: asString(g.desc),
        weight: asNumber(g.weight, 0), enabled: asBoolean(g.enabled, true),
        items: asArray(g.items).map(asObject).map((it) => ({
          title: asString(it.title), url: asString(it.url), desc: asString(it.desc), icon: asString(it.icon),
          weight: asNumber(it.weight, 0), enabled: asBoolean(it.enabled, true),
        })),
      })),
    },
    projects: { title: asString(pr.title), description: asString(pr.description) },
  };
}

export function serializePageModules(pm: PageModulesConfig): Record<string, Record<string, unknown>> {
  return {
    dynamic: {
      enable: true,
      title: pm.dynamic.title, description: pm.dynamic.description, profileUrl: pm.dynamic.profileUrl,
      showComment: pm.dynamic.showComment, itemsPerPage: pm.dynamic.itemsPerPage, apiUrl: pm.dynamic.apiUrl,
      memos: { ...pm.dynamic.memos },
    },
    friends: {
      enable: true,
      title: pm.friends.title, description: pm.friends.description,
      showCustomContent: pm.friends.showCustomContent, customContent: pm.friends.customContent,
      showComment: pm.friends.showComment, randomizeSort: pm.friends.randomizeSort,
    },
    gallery: {
      enable: true,
      title: pm.gallery.title, description: pm.gallery.description, columnWidth: pm.gallery.columnWidth,
    },
    sponsor: {
      enable: true,
      title: pm.sponsor.title, description: pm.sponsor.description, usage: pm.sponsor.usage,
      showSponsorsList: pm.sponsor.showSponsorsList, showComment: pm.sponsor.showComment,
      showButtonInPost: pm.sponsor.showButtonInPost,
      methods: pm.sponsor.methods.map((m) => ({ ...m })),
      sponsors: pm.sponsor.sponsors.map((s) => ({ ...s })),
    },
    bilibili: { uid: pm.bilibili.uid, apiUrl: 'https://api.bilibili.com' },
    bangumi: {
      userId: pm.bangumi.userId, mode: pm.bangumi.mode, apiUrl: pm.bangumi.apiUrl,
      subjectBaseUrl: pm.bangumi.subjectBaseUrl, categoryOrder: [...pm.bangumi.categoryOrder], nsfw: pm.bangumi.nsfw,
    },
    vndb: {
      userId: pm.vndb.userId, mode: pm.vndb.mode, downloadCovers: pm.vndb.downloadCovers,
      apiUrl: pm.vndb.apiUrl, vnBaseUrl: pm.vndb.vnBaseUrl, apiToken: pm.vndb.apiToken, nsfw: pm.vndb.nsfw,
    },
    mal: {
      username: pm.mal.username, clientId: pm.mal.clientId, apiUrl: pm.mal.apiUrl,
      animeBaseUrl: pm.mal.animeBaseUrl, mangaBaseUrl: pm.mal.mangaBaseUrl, nsfw: pm.mal.nsfw,
    },
    booknav: {
      enable: true, items: [],
      title: pm.booknav.title, description: pm.booknav.description,
      favicon: { ...pm.booknav.favicon },
      groups: pm.booknav.groups.map((g) => ({ ...g, items: g.items.map((it) => ({ ...it })) })),
    },
    projects: { title: pm.projects.title, description: pm.projects.description },
  };
}

export type ExtraThemeModules = Pick<
  ThemeConfig,
  | 'font' | 'code_block' | 'cover_image' | 'music' | 'mermaid' | 'plantuml'
  | 'sakura' | 'analytics' | 'live2d' | 'spine'
>;

export function defaultExtraThemeModules(): ExtraThemeModules {
  return {
    font: defaultFontModule(),
    code_block: defaultCodeBlockModule(),
    cover_image: defaultCoverImageModule(),
    music: defaultMusicModule(),
    mermaid: { enable: true, lightTheme: 'editor-light', darkTheme: 'editor-dark' },
    plantuml: { enable: true, server: 'https://www.plantuml.com/plantuml', lightTheme: '', darkTheme: 'cyborg' },
    sakura: defaultSakuraModule(),
    analytics: defaultAnalyticsModule(),
    live2d: defaultLive2DModule(),
    spine: defaultSpineModule(),
  };
}

export function adaptExtraThemeModules(configs: Record<string, unknown>): ExtraThemeModules {
  const d = defaultExtraThemeModules();
  const mm = asObject(configs.mermaid);
  const pu = asObject(configs.plantuml);
  return {
    font: adaptFontModule(configs.font),
    code_block: adaptCodeBlockModule(configs.expressiveCode),
    cover_image: adaptCoverImageModule(configs.coverImage),
    music: adaptMusicModule(configs.musicPlayer),
    mermaid: {
      enable: asBoolean(mm.enable, d.mermaid.enable),
      lightTheme: asString(mm.lightTheme, d.mermaid.lightTheme),
      darkTheme: asString(mm.darkTheme, d.mermaid.darkTheme),
    },
    plantuml: {
      enable: asBoolean(pu.enable, d.plantuml.enable),
      server: asString(pu.server, d.plantuml.server),
      lightTheme: asString(pu.lightTheme, ''),
      darkTheme: asString(pu.darkTheme, 'cyborg'),
    },
    sakura: adaptSakuraModule(configs.sakura),
    analytics: adaptAnalyticsModule(configs.analytics),
    live2d: adaptLive2DModule(configs.live2dWidget),
    spine: adaptSpineModule(configs.spineModel),
  };
}

export function serializeExtraThemeModules(t: ExtraThemeModules): Record<string, Record<string, unknown>> {
  return {
    font: {
      enable: t.font.enable, family: t.font.family, selected: [...t.font.selected],
      bannerTitleFont: t.font.bannerTitleFont, bannerSubtitleFont: t.font.bannerSubtitleFont,
      navbarTitleFont: t.font.navbarTitleFont, codeFont: t.font.codeFont,
      fontsList: t.font.fontsList.map((f) => ({
        ...f,
        ...(f.weights ? { weights: [...f.weights] } : {}),
        ...(f.styles ? { styles: [...f.styles] } : {}),
        ...(f.subsets ? { subsets: [...f.subsets] } : {}),
        ...(f.fallbacks ? { fallbacks: [...f.fallbacks] } : {}),
      })),
    },
    expressiveCode: {
      theme: t.code_block.darkTheme,
      darkTheme: t.code_block.darkTheme,
      lightTheme: t.code_block.lightTheme,
      pluginCollapsible: { ...t.code_block.pluginCollapsible },
      pluginLanguageBadge: { ...t.code_block.pluginLanguageBadge },
      pluginLanguageLogo: { ...t.code_block.pluginLanguageLogo, excludedLangs: [...t.code_block.pluginLanguageLogo.excludedLangs] },
    },
    coverImage: {
      enable: t.cover_image.enableInPost, mode: 'banner',
      enableInPost: t.cover_image.enableInPost,
      enableInPostOverlay: t.cover_image.enableInPostOverlay,
      showLoading: t.cover_image.showLoading,
      randomCoverImage: { ...t.cover_image.randomCoverImage, apis: [...t.cover_image.randomCoverImage.apis] },
    },
    musicPlayer: {
      showInNavbar: t.music.showInNavbar, showInSidebar: t.music.showInSidebar, mode: t.music.mode,
      volume: t.music.volume, playMode: t.music.playMode, showLyrics: t.music.showLyrics, autoplay: t.music.autoplay,
      meting: { ...t.music.meting, fallbackApis: [...t.music.meting.fallbackApis] },
      local: { playlist: t.music.local.playlist.map((s) => ({ ...s })) },
      localPlaylist: t.music.local.playlist.map((s) => ({ ...s })),
    },
    mermaid: { enable: t.mermaid.enable, lightTheme: t.mermaid.lightTheme, darkTheme: t.mermaid.darkTheme },
    plantuml: {
      enable: t.plantuml.enable, server: t.plantuml.server,
      lightTheme: t.plantuml.lightTheme, darkTheme: t.plantuml.darkTheme,
    },
    sakura: {
      enable: t.sakura.enable, sakuraNum: t.sakura.sakuraNum, limitTimes: t.sakura.limitTimes, zIndex: t.sakura.zIndex,
      size: { ...t.sakura.size }, opacity: { ...t.sakura.opacity },
      speed: {
        horizontal: { ...t.sakura.speed.horizontal },
        vertical: { ...t.sakura.speed.vertical },
        rotation: t.sakura.speed.rotation, fadeSpeed: t.sakura.speed.fadeSpeed,
      },
    },
    analytics: {
      enable: false, provider: '',
      googleAnalyticsId: t.analytics.googleAnalyticsId,
      microsoftClarityId: t.analytics.microsoftClarityId,
      umamiAnalytics: {
        ...t.analytics.umamiAnalytics,
        replays: { ...t.analytics.umamiAnalytics.replays },
      },
      la51Analytics: { ...t.analytics.la51Analytics },
    },
    live2dWidget: {
      enable: t.live2d.enable,
      // 未配置模型时写回 null（与后端默认值一致）；后端同时兼容 null 与空数组。
      model: t.live2d.models.length ? t.live2d.models.map((m) => ({ ...m })) : null,
      position: t.live2d.position, size: { ...t.live2d.size },
      primaryColor: t.live2d.primaryColor, transitionDuration: t.live2d.transitionDuration,
      transitionType: t.live2d.transitionType,
      menus: {
        items: t.live2d.menus.items.map((i) => ({ ...i })),
        extraItems: t.live2d.menus.extraItems.map((i) => ({ ...i })),
        align: t.live2d.menus.align,
      },
      tips: {
        ...t.live2d.tips,
        welcomeMessage: [...t.live2d.tips.welcomeMessage],
        messages: [...t.live2d.tips.messages],
        offset: { ...t.live2d.tips.offset },
      },
      responsive: { ...t.live2d.responsive },
      zIndex: t.live2d.zIndex,
    },
    spineModel: {
      enable: t.spine.enable, model: { ...t.spine.model },
      position: { ...t.spine.position }, size: { ...t.spine.size },
      interactive: {
        ...t.spine.interactive,
        clickAnimations: [...t.spine.interactive.clickAnimations],
        clickMessages: [...t.spine.interactive.clickMessages],
        idleAnimations: [...t.spine.interactive.idleAnimations],
      },
      responsive: { ...t.spine.responsive },
      zIndex: t.spine.zIndex, opacity: t.spine.opacity,
    },
  };
}
