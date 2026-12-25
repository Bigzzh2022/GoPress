export type PostStatus = 'draft' | 'published';
export type AdminPostStatus = PostStatus | 'trash';
export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  post_count: number;
  reference_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  description?: string;
  post_count: number;
  reference_count?: number;
  created_at: string;
  updated_at?: string;
}

// Readers only ever receive the author fields below: the API omits the email.
export interface PublicUser {
  id: number;
  name: string;
  avatar: string;
  bio: string;
}

export interface PostSummary {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  cover_image: string;
  word_count?: number;
  reading_minutes?: number;
  status: PostStatus;
  category_id: number | null;
  category: Category | null;
  tags: Tag[];
  author: PublicUser;
  published_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  password_protected?: boolean;
  series?: string;
  series_order?: number | null;
}

export interface PostLink {
  slug: string;
  title: string;
}

export interface PostDetail extends PostSummary {
  content_md: string;
  content_html: string;
  comment_override?: boolean | null;
  prev: PostLink | null;
  next: PostLink | null;
  locked?: boolean;
  password_hint?: string;
  license_name?: string;
  license_url?: string;
  source_link?: string;
  author_text?: string;
  series_posts?: PostSeriesItem[];
}

export interface ArchivePost {
  slug: string;
  title: string;
  published_at: string;
  category: Category | null;
  tags: Tag[];
}

export interface ArchiveYear {
  year: number;
  count: number;
  posts: ArchivePost[];
}

export interface PostPayload {
  title: string;
  slug: string;
  excerpt: string;
  content_md: string;
  cover_image: string;
  category_id: number | null;
  tag_ids: number[];
  status: PostStatus;
  published_at: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface DashboardData {
  post_count: number;
  published_count: number;
  draft_count: number;
  trash_count: number;
  category_count: number;
  tag_count: number;
  recent_posts: PostSummary[];
}

export interface PostQuery {
  page?: number;
  page_size?: number;
  keyword?: string;
  category?: string;
  tag?: string;
  status?: PostStatus | '';
}

export interface AdminPostQuery extends Omit<PostQuery, 'status'> {
  status?: AdminPostStatus | '';
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeNavLink {
  name: string;
  url: string;
  icon: string;
  external: boolean;
  children?: ThemeNavLink[];
  pageKey?: string;
}

export interface ThemeSocialLink {
  name: string;
  icon: string;
  url: string;
  show_name: boolean;
}

export interface ThemePostList {
  mode: 'list' | 'grid';
  description_lines: number;
  show_cover: boolean;
  show_published: boolean;
  show_category: boolean;
  show_tags: boolean;
  tag_count: number;
  show_stats: boolean;
  show_words: boolean;
  show_reading_time: boolean;
  mobile_mode: '' | 'list' | 'grid';
  cover_position: 'left' | 'right';
  show_stats_icons: boolean;
  tags_position: 'meta' | 'bottom';
  tags_bottom_style: 'chip' | 'text';
  masonry: boolean;
  column_width: number;
  cover_full_width: boolean;
  meta_show_words: boolean;
  stats_show_published: boolean;
}

export interface ThemeBanner {
  enable: boolean;
  mode: 'banner' | 'fullscreen' | 'overlay' | 'none';
  desktop: string[];
  mobile: string[];
  dim_opacity: number;
  title: string;
  subtitles: string[];
  typewriter: boolean;
  interval: number;
  transition: 'fade' | 'zoom' | 'slide' | 'kenburns';
  player_enable: boolean;
  player_url: string[];
  player_mode: 'order' | 'random';
  home_text_enable: boolean;
  title_size: string;
  subtitle_size: string;
  typewriter_speed: number;
  typewriter_delete_speed: number;
  typewriter_pause_time: number;
  links_enable: boolean;
  links: ThemeSocialLink[];
  carousel_enable: boolean;
  position: string;
  post_info_mode: 'description' | 'meta';
  navbar_transparent_mode: 'semi' | 'semifull' | 'none';
  navbar_blur: number;
  fullscreen_layout: 'classic' | 'hero';
  fullscreen_position: string;
  fullscreen_transparent_mode: 'semi' | 'semifull' | 'none';
  fullscreen_blur: number;
  blur_ramp_desktop: boolean;
  blur_ramp_mobile: boolean;
  waves_desktop: boolean;
  waves_mobile: boolean;
  gradient_desktop: boolean;
  gradient_mobile: boolean;
  gradient_height: string;
  overlay_z_index: number;
  overlay_opacity: number;
  overlay_blur: number;
  overlay_card_opacity: number;
}

export interface ThemeAnnouncement {
  enable: boolean;
  title: string;
  content: string;
  icon: string;
  type: '' | 'info' | 'warning' | 'success' | 'error';
  closable: boolean;
  link_enabled: boolean;
  link_text: string;
  link_url: string;
  external: boolean;
}

export type ThemeWidgetType =
  | 'profile' | 'announcement' | 'categories' | 'tags' | 'stats' | 'site_info'
  | 'music' | 'calendar' | 'sidebar_toc' | 'advertisement' | 'dynamic';

export interface ThemeWidget {
  type: ThemeWidgetType;
  enable: boolean;
  collapse_threshold: number;
  hide_on_post_page: boolean;
  position?: 'top' | 'sticky';
  show_on_post_page?: boolean;
  hide_on_non_post_page?: boolean;
  show_title?: boolean;
  specific_config?: Record<string, any>;
}

export interface ThemeSidebar {
  left: ThemeWidget[];
  right: ThemeWidget[];
  mobile: ThemeWidget[];
}

export interface SiteFeatures {
  search: boolean;
  archive: boolean;
  categories: boolean;
  tags: boolean;
  about: boolean;
  toc: boolean;
  friends?: boolean;
  sponsor?: boolean;
  guestbook?: boolean;
  bangumi?: boolean;
  vndb?: boolean;
  gallery?: boolean;
  bilibili?: boolean;
  dynamic?: boolean;
  booknav?: boolean;
  mal?: boolean;
  projects?: boolean;
  series?: boolean;
}

// ---- Firefly 文档模块的前端类型（新增子对象与后端模块保持同名键，便于无损双向映射） ----

export interface FontDefinition {
  name: string;
  cssVariable: string;
  provider: string;
  weights?: string[];
  styles?: string[];
  subsets?: string[];
  fallbacks?: string[];
  display?: string;
  src?: string;
  options?: Record<string, any>;
}

export interface FontModuleConfig {
  enable: boolean;
  family: string;
  selected: string[];
  bannerTitleFont: string;
  bannerSubtitleFont: string;
  navbarTitleFont: string;
  codeFont: string;
  fontsList: FontDefinition[];
}

export interface CodeBlockModuleConfig {
  darkTheme: string;
  lightTheme: string;
  pluginCollapsible: { enable: boolean; lineThreshold: number; previewLines: number; defaultCollapsed: boolean };
  pluginLanguageBadge: { enable: boolean };
  pluginLanguageLogo: { enable: boolean; color: string; excludedLangs: string[] };
}

export interface CoverImageModuleConfig {
  enableInPost: boolean;
  enableInPostOverlay: boolean;
  showLoading: boolean;
  randomCoverImage: { enable: boolean; apis: string[]; fallback: string };
}

export interface MermaidModuleConfig {
  enable: boolean;
  lightTheme: string;
  darkTheme: string;
}

export interface PlantUmlModuleConfig {
  enable: boolean;
  server: string;
  lightTheme: string;
  darkTheme: string;
}

export interface SakuraModuleConfig {
  enable: boolean;
  sakuraNum: number;
  limitTimes: number;
  zIndex: number;
  size: { min: number; max: number };
  opacity: { min: number; max: number };
  speed: {
    horizontal: { min: number; max: number };
    vertical: { min: number; max: number };
    rotation: number;
    fadeSpeed: number;
  };
}

export interface AnalyticsModuleConfig {
  googleAnalyticsId: string;
  microsoftClarityId: string;
  umamiAnalytics: {
    websiteId: string;
    scriptUrl: string;
    replaysScriptUrl: string;
    trackOutboundLinks: boolean;
    collectWebVitals: boolean;
    replays: {
      enabled: boolean; sampleRate: number; maskLevel: 'moderate' | 'strict';
      maxDuration: number; blockSelector: string;
    };
  };
  la51Analytics: {
    Id: string; sdkUrl: string; ck: string; autoTrack: boolean; hashMode: boolean; screenRecord: boolean;
  };
}

export interface Live2DModelItem {
  path: string;
  volume: number;
  scale: number;
  x: number;
  y: number;
}

export interface Live2DMenuItem {
  icon: string;
  label: string;
  action: string;
}

export interface Live2DModuleConfig {
  enable: boolean;
  models: Live2DModelItem[];
  position: 'bottom-left' | 'bottom-right';
  size: { width: number; height: number };
  primaryColor: string;
  transitionDuration: number;
  transitionType: 'slide' | 'fade';
  menus: { items: Live2DMenuItem[]; extraItems: Live2DMenuItem[]; align: 'left' | 'right' };
  tips: {
    enable: boolean; welcomeMessage: string[]; messages: string[];
    duration: number; interval: number; offset: { x: number; y: number };
  };
  responsive: { hideOnMobile: boolean; mobileBreakpoint: number };
  zIndex: number;
}

export interface SpineModuleConfig {
  enable: boolean;
  model: { path: string; scale: number; x: number; y: number };
  position: { corner: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'; offsetX: number; offsetY: number };
  size: { width: number; height: number };
  interactive: {
    enabled: boolean; clickAnimations: string[]; clickMessages: string[];
    messageDisplayTime: number; idleAnimations: string[]; idleInterval: number;
  };
  responsive: { hideOnMobile: boolean; mobileBreakpoint: number };
  zIndex: number;
  opacity: number;
}

export interface DisplayPanelConfig {
  enable: boolean;
  themeColorSwitchable: boolean;
  layoutSwitchable: boolean;
  cardBorderSwitchable: boolean;
  cardFollowThemeSwitchable: boolean;
  wallpaperModeSwitchable: boolean;
  fullscreenLayoutSwitchable: boolean;
  wavesSwitchable: boolean;
  gradientSwitchable: boolean;
  bannerTitleSwitchable: boolean;
  bannerCarouselSwitchable: boolean;
  overlayOpacitySwitchable: boolean;
  overlayBlurSwitchable: boolean;
  overlayCardOpacitySwitchable: boolean;
  sakuraSwitchable: boolean;
}

export interface ImmersiveReadingConfig {
  enable: boolean;
  defaultOn: boolean;
  tocEnabled: boolean;
  tocPosition: 'left' | 'right';
}

export interface MusicModuleConfig {
  showInNavbar: boolean;
  showInSidebar: boolean;
  mode: 'meting' | 'local';
  volume: number;
  playMode: 'list' | 'one' | 'random';
  showLyrics: boolean;
  autoplay: boolean;
  meting: { api: string; server: string; type: string; id: string; auth: string; fallbackApis: string[] };
  local: { playlist: LocalMusicTrack[] };
}

export interface LocalMusicTrack {
  name: string;
  artist: string;
  url: string;
  cover: string;
  lrc: string;
}

export interface MemosModuleConfig {
  enable: boolean;
  apiUrl: string;
  parent: string;
}

export interface DynamicPageModule {
  title: string;
  description: string;
  profileUrl: string;
  showComment: boolean;
  itemsPerPage: number;
  apiUrl: string;
  memos: MemosModuleConfig;
}

export interface FriendsPageModule {
  title: string;
  description: string;
  showCustomContent: boolean;
  customContent: string;
  showComment: boolean;
  randomizeSort: boolean;
}

export interface GalleryPageModule {
  title: string;
  description: string;
  columnWidth: number;
}

export interface SponsorMethod {
  name: string;
  icon: string;
  qrCode: string;
  link: string;
  description: string;
  enabled: boolean;
}

export interface SponsorRecord {
  name: string;
  avatar: string;
  amount: string;
  date: string;
}

export interface SponsorPageModule {
  title: string;
  description: string;
  usage: string;
  showSponsorsList: boolean;
  showComment: boolean;
  showButtonInPost: boolean;
  methods: SponsorMethod[];
  sponsors: SponsorRecord[];
}

export interface BilibiliModuleConfig {
  uid: string;
}

export interface BangumiModuleConfig {
  userId: string;
  mode: 'static' | 'dynamic';
  apiUrl: string;
  subjectBaseUrl: string;
  categoryOrder: string[];
  nsfw: 'off' | 'blur' | 'hide';
}

export interface VndbModuleConfig {
  userId: string;
  mode: 'static' | 'dynamic';
  downloadCovers: boolean;
  apiUrl: string;
  vnBaseUrl: string;
  apiToken: string;
  nsfw: 'off' | 'blur' | 'hide';
}

export interface MalModuleConfig {
  username: string;
  clientId: string;
  apiUrl: string;
  animeBaseUrl: string;
  mangaBaseUrl: string;
  nsfw: 'off' | 'blur' | 'hide';
}

export interface BooknavItem {
  title: string;
  url: string;
  desc: string;
  icon: string;
  weight: number;
  enabled: boolean;
}

export interface BooknavGroup {
  id: string;
  name: string;
  icon: string;
  desc: string;
  weight: number;
  enabled: boolean;
  items: BooknavItem[];
}

export interface BooknavPageModule {
  title: string;
  description: string;
  favicon: { enabled: boolean; api: string };
  groups: BooknavGroup[];
}

export interface ProjectsPageModule {
  title: string;
  description: string;
}

export interface PageModulesConfig {
  dynamic: DynamicPageModule;
  friends: FriendsPageModule;
  gallery: GalleryPageModule;
  sponsor: SponsorPageModule;
  bilibili: BilibiliModuleConfig;
  bangumi: BangumiModuleConfig;
  vndb: VndbModuleConfig;
  mal: MalModuleConfig;
  booknav: BooknavPageModule;
  projects: ProjectsPageModule;
}

export type SiteFeatureKey = keyof SiteFeatures;

export interface PostSeriesItem {
  slug: string;
  title: string;
  seriesOrder?: number | null;
  published?: string | null;
}

export interface DynamicItem {
  id: string;
  html: string;
  content_md?: string;
  images: { alt: string; src: string }[];
  search_text: string;
  pinned: boolean;
  location: string;
  published: string;
  published_ts?: number;
}

export interface FriendItem {
  id: string;
  name: string;
  url: string;
  avatar: string;
  description: string;
  tags: string[];
  weight: number;
  enabled: boolean;
}

export interface AlbumItem {
  id: string;
  name: string;
  description: string;
  date: string;
  location: string;
  tags: string[];
  cover: string;
  photoCount: number;
  passwordProtected: boolean;
  passwordHint: string;
}

export interface PhotoItem {
  id?: number;
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface SeriesGroup {
  name: string;
  count: number;
  cover: string;
  latest: string;
  posts: { slug: string; title: string; series_order?: number | null; published: string }[];
}

export interface ProjectLink {
  label: string;
  icon: string;
  value: string;
}

export interface ProjectItem {
  id: string;
  slug: string;
  title: string;
  published: string;
  draft: boolean;
  order: number;
  description: string;
  image: string;
  tags: string[];
  links: ProjectLink[];
  status: string;
  statusKnown?: boolean;
  lang: string;
  content?: string;
}

export interface CollectionItem {
  id: string | number;
  kind?: string;
  title: string;
  subtitle?: string;
  cover?: string;
  url: string;
  year?: string;
  season?: string;
  score?: number;
  userScore?: number;
  votes?: number;
  status?: string;
  statusKey?: string;
  tags?: string[];
  note?: string;
  progress?: string;
  lengthLabel?: string;
  started?: string;
  finished?: string;
  mediaType?: string;
  nsfw?: boolean;
}

export interface IntegrationResponse {
  configured: boolean;
  items: CollectionItem[];
  message?: string;
  warning?: string;
  statuses?: { name: string; count: number }[];
  stale?: boolean;
}

export interface BilibiliItem {
  id: number;
  title: string;
  cover: string;
  type: string;
  score: number;
  date: string;
  status: string;
  progress: string;
  summary: string;
  url: string;
}

export interface LicenseSettings {
  enable: boolean;
  name: string;
  url: string;
}

export type CommentProvider = 'none' | 'waline' | 'twikoo' | 'giscus' | 'disqus' | 'artalk';

export interface CommentSettings {
  enabled: boolean;
  provider: CommentProvider;
  waline: { serverURL: string; lang?: string; login?: string; emoji?: string[]; visitorCount?: boolean };
  twikoo: { envId: string; lang?: string; visitorCount?: boolean; jsUrl?: string; cssUrl?: string };
  giscus: {
    repo: string; repoId: string; category: string; categoryId: string;
    mapping: string; lang: string; strict?: string; reactionsEnabled?: string;
    emitMetadata?: string; inputPosition?: string; loading?: string;
  };
  disqus: { shortname: string };
  artalk?: { server: string; locale?: string; visitorCount?: boolean; jsUrl?: string; cssUrl?: string };
}

export interface ThemeConfig {
  theme_hue: number;
  default_mode: ThemeMode;
  site_start_date: string;
  navbar_title: string;
  navbar_logo: string;
  favicon: string;
  copyright_name: string;
  powered_by: string;
  posts_per_page: number;
  post_list: ThemePostList;
  category_bar: boolean;
  fold_article: boolean;
  sidebar_enabled: boolean;
  sidebar_position: 'left' | 'right' | 'both';
  hide_sidebar_on_post_page: boolean;
  post_navigation: boolean;
  related_posts: boolean;
  share: boolean;
  comments_enabled: boolean;
  comments_review: boolean;
  about_content: string;
  nav_links: ThemeNavLink[];
  social_links: ThemeSocialLink[];
  banner: ThemeBanner;
  announcement: ThemeAnnouncement;
  sidebar: ThemeSidebar;
  features: SiteFeatures;
  license: LicenseSettings;
  // 文档对齐扩展字段
  site_url: string;
  site_lang: string;
  site_keywords: string[];
  timezone: string;
  favicons: { src: string; theme: string; sizes: string }[];
  page_width: number;
  card_border: boolean;
  card_follow_theme: boolean;
  category_style: 'pill' | 'rectangle';
  tag_style: 'pill' | 'pill-gray' | 'rectangle';
  navbar_logo_dark: string;
  navbar_logo_type: 'image' | 'url' | 'icon';
  navbar_logo_alt: string;
  navbar_width_full: boolean;
  navbar_menu_align: 'left' | 'center';
  navbar_follow_theme: boolean;
  navbar_mode: 'static' | 'fixed' | 'dynamic';
  tablet_sidebar: 'left' | 'right';
  no_sidebar_content_width: number;
  footer_html: string;
  guestbook_content: string;
  callout_theme: 'github' | 'obsidian' | 'vitepress' | 'docusaurus';
  python_admonitions: boolean;
  show_last_modified: boolean;
  outdated_threshold: number;
  random_posts: boolean;
  generate_og_images: boolean;
  feed_content_mode: 'full' | 'summary';
  no_referrer_domains: string[];
  immersive_reading: ImmersiveReadingConfig;
  display_panel: DisplayPanelConfig;
  font: FontModuleConfig;
  code_block: CodeBlockModuleConfig;
  cover_image: CoverImageModuleConfig;
  music: MusicModuleConfig;
  mermaid: MermaidModuleConfig;
  plantuml: PlantUmlModuleConfig;
  sakura: SakuraModuleConfig;
  analytics: AnalyticsModuleConfig;
  live2d: Live2DModuleConfig;
  spine: SpineModuleConfig;
}

export interface SiteSettings {
  site_name: string;
  site_tagline: string;
  site_description: string;
  footer_text: string;
  contact_email: string;
  profile_name: string;
  profile_bio: string;
  profile_avatar: string;
  comments: CommentSettings;
  theme: ThemeConfig;
  page_modules: PageModulesConfig;
}

export interface MediaItem {
  id: number;
  original_name: string;
  url: string;
  mime_type: string;
  size: number;
  created_at: string;
}

export type MediaKind = 'image' | 'audio';

export interface MediaQuery {
  page?: number;
  page_size?: number;
  keyword?: string;
  kind?: MediaKind | '';
}

export interface BuildInfo {
  version: string;
  commit: string;
  short_commit: string;
  build_time: string;
}

export interface UpdateCommit {
  sha: string;
  short_sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface UpdateStatus {
  repository: string;
  branch: string;
  current: BuildInfo;
  latest: UpdateCommit | null;
  behind: number;
  update_available: boolean;
  comparable: boolean;
  compare_url: string;
  commits: UpdateCommit[];
  checked_at: string;
  cached: boolean;
}

export interface SyncCapability {
  supported: boolean;
  mode: 'compose-agent' | 'command' | 'unavailable' | string;
  agentOnline: boolean;
  reason: string;
  manualCommand: string;
}

export interface SyncTask {
  id: string;
  status: 'queued' | 'running' | 'success' | 'failed' | string;
  mode: string;
  phase: string;
  targetCommit: string;
  fromCommit: string;
  toCommit: string;
  message: string;
  logs: string[];
  startedAt: string;
  finishedAt: string | null;
}

export interface UpdateOverview {
  update: UpdateStatus | null;
  sync: SyncCapability;
  activeTask: SyncTask | null;
  lastTask: SyncTask | null;
  history: SyncTask[];
  lastChecked: boolean;
}

export interface TaxonomyDeleteOptions {
  force?: boolean;
  replacement?: number;
}
