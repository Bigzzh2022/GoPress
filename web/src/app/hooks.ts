import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adaptSettings, fetchPublicConfigs } from '../lib/api';

export function useDocumentTitle(title: string) {
  const settingsQuery = useQuery({
    queryKey: ['public', 'configs'],
    queryFn: fetchPublicConfigs,
    staleTime: 5 * 60 * 1000,
  });
  const settings = settingsQuery.data ? adaptSettings(settingsQuery.data) : undefined;
  const siteName = settings?.site_name || 'GoPress';
  const tagline = settings ? settings.site_tagline : 'CODE & CURIOSITY';
  useEffect(() => {
    document.title = title ? `${title} · ${siteName}` : tagline ? `${siteName} · ${tagline}` : siteName;
  }, [title, siteName, tagline]);
}
