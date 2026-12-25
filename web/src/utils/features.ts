import type { SiteFeatureKey, SiteFeatures, ThemeNavLink } from '../types';

const knownFeatureKeys = new Set<string>([
  'search', 'archive', 'categories', 'tags', 'about', 'toc',
  'friends', 'sponsor', 'guestbook', 'bangumi', 'vndb', 'gallery',
  'bilibili', 'dynamic', 'booknav', 'mal', 'projects', 'series',
]);

const featureByPath: Record<string, SiteFeatureKey> = {
  '/search': 'search',
  '/archive': 'archive',
  '/categories': 'categories',
  '/tags': 'tags',
  '/about': 'about',
  '/friends': 'friends',
  '/sponsor': 'sponsor',
  '/guestbook': 'guestbook',
  '/bangumi': 'bangumi',
  '/vndb': 'vndb',
  '/bilibili': 'bilibili',
  '/dynamic': 'dynamic',
  '/dynamics': 'dynamic',
  '/booknav': 'booknav',
  '/myanimelist': 'mal',
  '/mal': 'mal',
};

/** 页面开关缺省值均为开启；显式 false 才视为关闭。 */
export function isFeatureOn(features: SiteFeatures, key: SiteFeatureKey): boolean {
  return features[key] !== false;
}

/** 外部链接不受本站功能开关影响；pageKey 优先，其次按 pathname 匹配对应页面开关。 */
export function featureForLink(url: string, pageKey?: string): SiteFeatureKey | null {
  const value = (url || '').trim();
  if (pageKey && knownFeatureKeys.has(pageKey)) return pageKey as SiteFeatureKey;
  if (!value || value === '#' || value.startsWith('//')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null; // http:, mailto:, tel: 等 scheme 均视为站外
  if (!value.startsWith('/')) return null;
  const pathname = value.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (featureByPath[pathname]) return featureByPath[pathname];
  if (pathname.startsWith('/gallery/')) return 'gallery';
  if (pathname.startsWith('/projects/')) return 'projects';
  if (pathname.startsWith('/series/')) return 'series';
  return null;
}

/**
 * 根据页面/功能开关过滤导航链接（对应 Firefly navbar 文档）：
 * 1. 链接本身或其 pageKey 对应功能关闭时隐藏；
 * 2. 父菜单的所有子项都被隐藏时，父菜单也隐藏；
 * 3. 父菜单只剩一个可见子项时，直接显示该子项（去除父级包裹）。
 * 不修改传入的菜单配置数组。
 */
export function filterNavLinksByFeatures(links: ThemeNavLink[], features: SiteFeatures): ThemeNavLink[] {
  const result: ThemeNavLink[] = [];
  for (const link of links) {
    const key = featureForLink(link.url, link.pageKey);
    if (key && !isFeatureOn(features, key)) continue;
    if (link.children && link.children.length > 0) {
      const children = filterNavLinksByFeatures(link.children, features);
      if (children.length === 0) continue;
      if (children.length === 1) {
        result.push({ ...children[0] });
        continue;
      }
      result.push({ ...link, children });
    } else {
      result.push({ ...link, children: undefined });
    }
  }
  return result;
}

// 预设菜单名称翻译：仅当菜单名称仍是预设默认名时才随站点语言自动翻译，自定义名称原样显示。
const navTranslations: Record<string, Record<string, string>> = {
  主页: { zh_TW: '主頁', en: 'Home', ja: 'ホーム', ru: 'Главная', ko: '홈' },
  文章: { zh_TW: '文章', en: 'Articles', ja: '記事', ru: 'Статьи', ko: '글' },
  归档: { zh_TW: '歸檔', en: 'Archive', ja: 'アーカイブ', ru: 'Архив', ko: '아카이브' },
  分类: { zh_TW: '分類', en: 'Categories', ja: 'カテゴリ', ru: 'Категории', ko: '분류' },
  标签: { zh_TW: '標籤', en: 'Tags', ja: 'タグ', ru: 'Теги', ko: '태그' },
  系列: { zh_TW: '系列', en: 'Series', ja: 'シリーズ', ru: 'Серии', ko: '시리즈' },
  社交: { zh_TW: '社交', en: 'Social', ja: '社交', ru: 'Общение', ko: '소셜' },
  友链: { zh_TW: '友鏈', en: 'Friends', ja: 'リンク', ru: 'Ссылки', ko: '링크' },
  留言板: { zh_TW: '留言板', en: 'Guestbook', ja: '掲示板', ru: 'Гостевая', ko: '방명록' },
  打赏: { zh_TW: '打賞', en: 'Sponsor', ja: '支援', ru: 'Поддержать', ko: '후원' },
  我的: { zh_TW: '我的', en: 'My Pages', ja: 'マイページ', ru: 'Моё', ko: '내 공간' },
  相册: { zh_TW: '相冊', en: 'Gallery', ja: 'アルバム', ru: 'Галерея', ko: '갤러리' },
  动态: { zh_TW: '動態', en: 'Moments', ja: '動態', ru: 'Динамика', ko: '소식' },
  番组计划: { zh_TW: '番組計劃', en: 'Bangumi', ja: 'Bangumi', ru: 'Bangumi', ko: 'Bangumi' },
  书签导航: { zh_TW: '書籤導航', en: 'Bookmarks', ja: 'ブックマーク', ru: 'Закладки', ko: '북마크' },
  关于: { zh_TW: '關於', en: 'About', ja: 'について', ru: 'О сайте', ko: '소개' },
  关于我: { zh_TW: '關於我', en: 'About Me', ja: '私について', ru: 'Обо мне', ko: '자기소개' },
  全部文章: { zh_TW: '全部文章', en: 'All Posts', ja: 'すべての記事', ru: 'Все статьи', ko: '전체 글' },
  项目: { zh_TW: '項目', en: 'Projects', ja: 'プロジェクト', ru: 'Проекты', ko: '프로젝트' },
  链接: { zh_TW: '連結', en: 'Links', ja: 'リンク', ru: 'Ссылки', ko: '링크' },
  VNDB: {},
  MyAnimeList: {},
  哔哩哔哩: { zh_TW: '嗶哩嗶哩', ja: 'ビリビリ' },
};

export function normalizeSiteLang(lang?: string): string {
  const raw = (lang || 'zh-CN').trim().replace('-', '_').toLowerCase();
  if (raw.startsWith('zh_tw')) return 'zh_TW';
  if (raw.startsWith('en')) return 'en';
  if (raw.startsWith('ja')) return 'ja';
  if (raw.startsWith('ru')) return 'ru';
  if (raw.startsWith('ko')) return 'ko';
  return 'zh_CN';
}

export function localizeNavText(name: string, lang?: string): string {
  const target = normalizeSiteLang(lang);
  if (target === 'zh_CN') return name;
  const entry = navTranslations[name];
  if (!entry) return name;
  return entry[target] ?? name;
}
