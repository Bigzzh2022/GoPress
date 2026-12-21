export type PostStatus = 'draft' | 'published';
export type AdminPostStatus = PostStatus | 'trash';
export type BatchAction = 'publish' | 'draft' | 'delete' | 'restore' | 'purge';

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  post_count: number;
  created_at: string;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  post_count: number;
  created_at: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  avatar: string;
  bio: string;
  role: string;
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
}

export interface PostLink {
  slug: string;
  title: string;
}

export interface PostDetail extends PostSummary {
  content_md: string;
  content_html: string;
  prev: PostLink | null;
  next: PostLink | null;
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

export interface ApiResponse<T> {
  data: T;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export interface AuthPayload {
  access_token: string;
  user: User;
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
}

export interface ThemeBanner {
  enable: boolean;
  mode: 'banner' | 'fullscreen' | 'none';
  desktop: string[];
  mobile: string[];
  dim_opacity: number;
  title: string;
  subtitles: string[];
  typewriter: boolean;
  interval: number;
  transition: 'fade' | 'zoom';
}

export interface ThemeAnnouncement {
  enable: boolean;
  title: string;
  content: string;
  closable: boolean;
  link_enabled: boolean;
  link_text: string;
  link_url: string;
  external: boolean;
}

export type ThemeWidgetType = 'profile' | 'announcement' | 'categories' | 'tags' | 'stats' | 'site_info';

export interface ThemeWidget {
  type: ThemeWidgetType;
  enable: boolean;
  collapse_threshold: number;
  hide_on_post_page: boolean;
}

export interface ThemeSidebar {
  left: ThemeWidget[];
  right: ThemeWidget[];
  mobile: ThemeWidget[];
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
}

export interface SiteSettings {
  site_name: string;
  site_tagline: string;
  site_description: string;
  footer_text: string;
  contact_email: string;
  theme: ThemeConfig;
}

export interface PasswordPayload {
  current_password: string;
  new_password: string;
}

export interface MediaItem {
  id: number;
  original_name: string;
  url: string;
  mime_type: string;
  size: number;
  created_at: string;
}

export type MediaKind = 'image' | 'video' | 'audio' | 'other';

export interface MediaQuery {
  page?: number;
  page_size?: number;
  keyword?: string;
  kind?: MediaKind | '';
}

export interface CommentItem {
  id: number;
  post_id: number;
  parent_id: number | null;
  nickname: string;
  avatar: string;
  content: string;
  created_at: string;
  replies: CommentItem[];
}

export interface CommentList {
  items: CommentItem[];
  total: number;
  comment_count: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface CommentPayload {
  nickname: string;
  email: string;
  qq?: string;
  content: string;
  parent_id?: number | null;
  website?: string;
}

export interface AdminComment {
  id: number;
  post_id: number;
  post_title: string;
  post_slug: string;
  parent_id: number | null;
  parent_nickname: string;
  nickname: string;
  email: string;
  qq: string;
  content: string;
  status: 'pending' | 'approved';
  created_at: string;
}

export interface AdminCommentQuery {
  page?: number;
  page_size?: number;
  keyword?: string;
  post_id?: number;
  status?: 'pending' | 'approved' | '';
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
