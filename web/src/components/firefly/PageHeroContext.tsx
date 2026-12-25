import { createContext, useContext } from 'react';
import type { TocItem } from '../../utils/markdown';
import type { BannerMeta } from './Banner';

export interface PageHero {
  variant: 'post' | 'page';
  pageTitle?: string;
  meta?: BannerMeta;
}

interface PageHeroContextValue {
  hero: PageHero | null;
  setHero: (hero: PageHero | null) => void;
  toc: TocItem[];
  setToc: (items: TocItem[]) => void;
}

export const PageHeroContext = createContext<PageHeroContextValue>({
  hero: null,
  setHero: () => undefined,
  toc: [],
  setToc: () => undefined,
});

export function usePageHero() {
  return useContext(PageHeroContext);
}
