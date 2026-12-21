import { createContext, useContext } from 'react';
import type { BannerMeta } from './Banner';

export interface PageHero {
  variant: 'post' | 'page';
  pageTitle?: string;
  meta?: BannerMeta;
}

interface PageHeroContextValue {
  hero: PageHero | null;
  setHero: (hero: PageHero | null) => void;
}

export const PageHeroContext = createContext<PageHeroContextValue>({
  hero: null,
  setHero: () => undefined,
});

export function usePageHero() {
  return useContext(PageHeroContext);
}
