import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { PublicUser, SiteSettings, ThemeConfig } from '../types';
import {
  defaultSiteDescription,
  defaultSiteName,
  defaultSiteTagline,
  defaultThemeConfig,
} from './firefly';

export interface SiteConfigValue {
  settings?: SiteSettings;
  profile?: PublicUser;
  theme: ThemeConfig;
  siteName: string;
  tagline: string;
  description: string;
  contactEmail: string;
  navbarTitle: string;
  copyrightName: string;
}

const fallbackValue: SiteConfigValue = {
  theme: defaultThemeConfig,
  siteName: defaultSiteName,
  tagline: defaultSiteTagline,
  description: defaultSiteDescription,
  contactEmail: '',
  navbarTitle: defaultSiteName,
  copyrightName: defaultSiteName,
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
  };
}

export function SiteConfigProvider({
  settings,
  profile,
  children,
}: {
  settings?: SiteSettings;
  profile?: PublicUser;
  children: ReactNode;
}) {
  const value = useMemo<SiteConfigValue>(() => {
    const theme = resolveTheme(settings?.theme);
    const siteName = settings?.site_name || defaultSiteName;
    return {
      settings,
      profile,
      theme,
      siteName,
      tagline: settings?.site_tagline || defaultSiteTagline,
      description: settings?.site_description || defaultSiteDescription,
      contactEmail: settings?.contact_email || '',
      navbarTitle: theme.navbar_title || siteName,
      copyrightName: theme.copyright_name || profile?.name || siteName,
    };
  }, [settings, profile]);

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
