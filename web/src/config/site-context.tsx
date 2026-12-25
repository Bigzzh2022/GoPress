import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { PageModulesConfig, PublicUser, SiteSettings, ThemeConfig } from '../types';
import { defaultPageModules } from '../lib/module-mappers';
import {
  defaultSiteDescription,
  defaultSiteName,
  defaultSiteTagline,
  defaultThemeConfig,
} from './firefly';

export interface SiteConfigValue {
  ready: boolean;
  settings?: SiteSettings;
  profile?: PublicUser;
  pageModules: PageModulesConfig;
  theme: ThemeConfig;
  siteName: string;
  tagline: string;
  description: string;
  contactEmail: string;
  navbarTitle: string;
  copyrightName: string;
  resolvedMode: 'light' | 'dark';
}

const fallbackValue: SiteConfigValue = {
  ready: false,
  pageModules: defaultPageModules(),
  theme: defaultThemeConfig,
  siteName: defaultSiteName,
  tagline: defaultSiteTagline,
  description: defaultSiteDescription,
  contactEmail: '',
  navbarTitle: defaultSiteName,
  copyrightName: defaultSiteName,
  resolvedMode: 'light',
};

const SiteConfigContext = createContext<SiteConfigValue>(fallbackValue);

export function resolveTheme(theme?: Partial<ThemeConfig>): ThemeConfig {
  if (!theme) return defaultThemeConfig;
  return {
    ...defaultThemeConfig,
    ...theme,
    post_list: { ...defaultThemeConfig.post_list, ...theme.post_list },
    banner: { ...defaultThemeConfig.banner, ...theme.banner },
    announcement: { ...defaultThemeConfig.announcement, ...theme.announcement },
    nav_links: theme.nav_links ?? defaultThemeConfig.nav_links,
    social_links: theme.social_links ?? defaultThemeConfig.social_links,
    sidebar: {
      left: theme.sidebar?.left ?? defaultThemeConfig.sidebar.left,
      right: theme.sidebar?.right ?? defaultThemeConfig.sidebar.right,
      mobile: theme.sidebar?.mobile ?? defaultThemeConfig.sidebar.mobile,
    },
    features: { ...defaultThemeConfig.features, ...theme.features },
    license: { ...defaultThemeConfig.license, ...theme.license },
    immersive_reading: { ...defaultThemeConfig.immersive_reading, ...theme.immersive_reading },
    display_panel: { ...defaultThemeConfig.display_panel, ...theme.display_panel },
    font: { ...defaultThemeConfig.font, ...theme.font },
    code_block: {
      ...defaultThemeConfig.code_block,
      ...theme.code_block,
      pluginCollapsible: {
        ...defaultThemeConfig.code_block.pluginCollapsible,
        ...theme.code_block?.pluginCollapsible,
      },
      pluginLanguageBadge: {
        ...defaultThemeConfig.code_block.pluginLanguageBadge,
        ...theme.code_block?.pluginLanguageBadge,
      },
      pluginLanguageLogo: {
        ...defaultThemeConfig.code_block.pluginLanguageLogo,
        ...theme.code_block?.pluginLanguageLogo,
      },
    },
    cover_image: {
      ...defaultThemeConfig.cover_image,
      ...theme.cover_image,
      randomCoverImage: {
        ...defaultThemeConfig.cover_image.randomCoverImage,
        ...theme.cover_image?.randomCoverImage,
      },
    },
    music: {
      ...defaultThemeConfig.music,
      ...theme.music,
      meting: { ...defaultThemeConfig.music.meting, ...theme.music?.meting },
      local: { playlist: theme.music?.local?.playlist ?? defaultThemeConfig.music.local.playlist },
    },
    mermaid: { ...defaultThemeConfig.mermaid, ...theme.mermaid },
    plantuml: { ...defaultThemeConfig.plantuml, ...theme.plantuml },
    sakura: { ...defaultThemeConfig.sakura, ...theme.sakura },
    analytics: { ...defaultThemeConfig.analytics, ...theme.analytics },
    live2d: { ...defaultThemeConfig.live2d, ...theme.live2d },
    spine: { ...defaultThemeConfig.spine, ...theme.spine },
  };
}

export function SiteConfigProvider({
  settings,
  profile,
  ready,
  resolvedMode = 'light',
  children,
}: {
  settings?: SiteSettings;
  profile?: PublicUser;
  ready?: boolean;
  resolvedMode?: 'light' | 'dark';
  children: ReactNode;
}) {
  const value = useMemo<SiteConfigValue>(() => {
    const theme = resolveTheme(settings?.theme);
    const siteName = settings?.site_name || defaultSiteName;
    return {
      ready: ready ?? settings !== undefined,
      settings,
      profile,
      pageModules: settings?.page_modules ?? defaultPageModules(),
      theme,
      siteName,
      tagline: settings ? settings.site_tagline : defaultSiteTagline,
      description: settings ? settings.site_description : defaultSiteDescription,
      contactEmail: settings?.contact_email || '',
      navbarTitle: theme.navbar_title || siteName,
      copyrightName: theme.copyright_name || profile?.name || siteName,
      resolvedMode,
    };
  }, [settings, profile, ready, resolvedMode]);

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
