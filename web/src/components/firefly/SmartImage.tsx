import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useSiteConfig } from '../../config/site-context';
import { shouldNoReferrer } from '../../utils/images';

/**
 * 支持随机封面 image: "api" 的图片组件：按配置的 API 顺序尝试，全部失败后回退 fallback。
 * 同时处理防盗链 no-referrer 与可选的加载动画。
 */
export function SmartImage({
  src,
  alt = '',
  className = '',
  style,
  fallbackNode = null,
  loading = 'lazy',
  onClick,
}: {
  src: string | undefined;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  fallbackNode?: ReactNode;
  loading?: 'eager' | 'lazy';
  onClick?: () => void;
}) {
  const { theme } = useSiteConfig();
  const randomCfg = theme.cover_image.randomCoverImage;
  const isApi = (src || '').trim() === 'api';

  const candidates = useMemo(() => {
    if (!isApi) return src ? [src] : [];
    const apis = randomCfg.enable ? randomCfg.apis.filter((a) => a.trim()) : [];
    const list = [...apis];
    if (randomCfg.fallback.trim()) list.push(randomCfg.fallback.trim());
    return list;
  }, [isApi, src, randomCfg.enable, randomCfg.apis, randomCfg.fallback]);

  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    setIdx(0);
    setLoaded(false);
    setExhausted(false);
  }, [src, candidates.join('|')]);

  const currentSrc = !exhausted && idx < candidates.length ? candidates[idx] : '';
  if (!currentSrc) return <>{fallbackNode}</>;

  const referrer = shouldNoReferrer(currentSrc, theme.no_referrer_domains) ? 'no-referrer' : undefined;
  return (
    <span className={`ff-smart-image${theme.cover_image.showLoading && !loaded ? ' is-loading' : ''}`} style={{ display: 'contents' }}>
      <img
        key={currentSrc}
        src={currentSrc}
        alt={alt}
        className={className}
        style={style}
        loading={loading}
        referrerPolicy={referrer}
        onClick={onClick}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (idx + 1 < candidates.length) setIdx(idx + 1);
          else setExhausted(true);
        }}
      />
    </span>
  );
}
