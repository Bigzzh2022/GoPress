import { useEffect, useState } from 'react';
import { useSiteConfig } from '../../config/site-context';
import { resolveSocialHref } from '../../utils/firefly';
import { FfIcon } from './Icon';
import { WallpaperVideo } from './WallpaperVideo';
import type { ThemeSocialLink } from '../../types';

/** 覆盖透明（overlay）与全屏 hero 固定壁纸模式的全局壁纸背景层。 */
export function GlobalWallpaperLayer({
  videoPlaying = true,
  onVideoAllFailed,
}: {
  videoPlaying?: boolean;
  onVideoAllFailed?: () => void;
}) {
  const { theme } = useSiteConfig();
  const banner = theme.banner;
  const mode = banner.mode;
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 1023px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  if (!banner.enable || (mode !== 'overlay' && !(mode === 'fullscreen' && banner.fullscreen_layout === 'hero'))) {
    return null;
  }

  const images = (isMobile ? banner.mobile : banner.desktop).filter(Boolean);
  const pos = mode === 'overlay' ? banner.position : banner.fullscreen_position;
  const useVideo = banner.player_enable && banner.player_url.length > 0;

  return (
    <div className={`ff-global-wallpaper is-mode-${mode}`} aria-hidden="true">
      {useVideo ? (
        <WallpaperVideo urls={banner.player_url} mode={banner.player_mode} playing={videoPlaying} className="ff-wallpaper-video" onAllFailed={onVideoAllFailed} />
      ) : (
        images.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            loading={i === 0 ? 'eager' : 'lazy'}
            className="ff-global-wallpaper-img"
            style={{ objectPosition: pos }}
          />
        ))
      )}
      {!images.length && !useVideo && <div className="ff-global-wallpaper-empty" />}
    </div>
  );
}

/** fullscreen hero 布局首页首屏文字区（100lvh，文字随滚动视差淡出，内容从下方滑入覆盖壁纸）。 */
export function HeroHomeStage() {
  const { theme, tagline, contactEmail } = useSiteConfig();
  const banner = theme.banner;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const vh = Math.max(window.innerHeight, 1);
        setProgress(Math.min(1, Math.max(0, window.scrollY / (vh * 0.85))));
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!banner.enable || banner.mode !== 'fullscreen' || banner.fullscreen_layout !== 'hero') return null;

  const links: ThemeSocialLink[] = banner.links;

  return (
    <section
      className="ff-hero-stage"
      aria-label="首页首屏横幅"
      style={{ opacity: 1 - progress, transform: `translateY(${-progress * 64}px)` }}
    >
      {banner.home_text_enable && (
        <div className="ff-hero-stage-inner">
          <h1 className="ff-banner-title" style={{ fontSize: banner.title_size, fontFamily: 'var(--font-banner-title)' }}>
            {banner.title || tagline}
          </h1>
          {banner.subtitles.length > 0 && (
            <p className="ff-banner-subtitle" style={{ fontSize: banner.subtitle_size }}>
              {banner.subtitles[Math.floor(Math.random() * banner.subtitles.length)]}
            </p>
          )}
          {banner.links_enable && links.length > 0 && (
            <div className="ff-banner-links">
              {links.map((link) => {
                const href = resolveSocialHref(link, contactEmail);
                return (
                  <a key={link.name} className="ff-banner-link" href={href} target={href.startsWith('http') ? '_blank' : undefined} rel={href.startsWith('http') ? 'noreferrer noopener' : undefined} aria-label={link.name}>
                    <FfIcon name={link.icon} size={16} />
                    {link.show_name && <span>{link.name}</span>}
                  </a>
                );
              })}
            </div>
          )}
          <a className="ff-scroll-down is-relative" href="#main-content" aria-label="滚动到正文">
            <FfIcon name="chevronDown" size={20} />
            <span>SCROLL</span>
          </a>
        </div>
      )}
    </section>
  );
}
