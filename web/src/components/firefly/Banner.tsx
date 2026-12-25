import { useEffect, useMemo, useRef, useState } from 'react';
import { useSiteConfig } from '../../config/site-context';
import type { ThemeSocialLink } from '../../types';
import { formatDate, resolveSocialHref } from '../../utils/firefly';
import { FfIcon } from './Icon';
import { WallpaperVideo } from './WallpaperVideo';

export interface BannerMeta {
  title: string;
  description?: string;
  published?: string | null;
  updated?: string | null;
  words?: number;
  minutes?: number;
  image?: string;
}

interface BannerProps {
  variant: 'home' | 'post' | 'page';
  pageTitle?: string;
  meta?: BannerMeta | null;
  videoPlaying?: boolean;
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function BannerLink({ link }: { link: ThemeSocialLink }) {
  const { contactEmail } = useSiteConfig();
  const href = resolveSocialHref(link, contactEmail);
  const content = (
    <>
      <FfIcon name={link.icon} size={16} />
      {link.show_name && <span>{link.name}</span>}
    </>
  );
  if (href.startsWith('mailto:') || href.startsWith('http')) {
    return (
      <a
        className="ff-banner-link"
        href={href}
        target={href.startsWith('http') ? '_blank' : undefined}
        rel={href.startsWith('http') ? 'noreferrer noopener' : undefined}
        aria-label={link.name}
        title={link.name}
      >
        {content}
      </a>
    );
  }
  return (
    <a className="ff-banner-link" href={href} aria-label={link.name} title={link.name}>
      {content}
    </a>
  );
}

function Typewriter({
  lines,
  enabled,
  speed,
  deleteSpeed,
  pauseTime,
  fontSize,
}: {
  lines: string[];
  enabled: boolean;
  speed: number;
  deleteSpeed: number;
  pauseTime: number;
  fontSize: string;
}) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!lines.length) {
      setText('');
      return undefined;
    }
    if (!enabled) {
      setText(lines[Math.floor(Math.random() * lines.length)]);
      return undefined;
    }
    let lineIndex = 0;
    let charIndex = 0;
    let deleting = false;
    let timer = 0;

    const tick = () => {
      const current = lines[lineIndex] ?? '';
      if (!deleting) {
        charIndex += 1;
        setText(current.slice(0, charIndex));
        if (charIndex >= current.length) {
          deleting = true;
          timer = window.setTimeout(tick, pauseTime);
          return;
        }
        timer = window.setTimeout(tick, speed);
        return;
      }
      charIndex -= 1;
      setText(current.slice(0, charIndex));
      if (charIndex <= 0) {
        deleting = false;
        lineIndex = (lineIndex + 1) % lines.length;
        timer = window.setTimeout(tick, Math.max(deleteSpeed * 4, 200));
        return;
      }
      timer = window.setTimeout(tick, deleteSpeed);
    };

    timer = window.setTimeout(tick, 350);
    return () => window.clearTimeout(timer);
  }, [lines, enabled, speed, deleteSpeed, pauseTime]);

  if (!lines.length) return null;
  return (
    <div className="ff-banner-subtitle" style={{ fontSize }} aria-live="off">
      {text}
      {enabled && <span className="ff-typewriter-caret" aria-hidden="true" />}
    </div>
  );
}

export function Banner({ variant, pageTitle, meta, videoPlaying = true }: BannerProps) {
  const { theme, tagline, navbarTitle } = useSiteConfig();
  const banner = theme.banner;
  const isMobile = useMediaQuery('(max-width: 1023px)');
  const images = useMemo(
    () => (isMobile ? banner.mobile : banner.desktop),
    [banner.mobile, banner.desktop, isMobile],
  );
  const [active, setActive] = useState(() => Math.floor(Math.random() * Math.max(images.length, 1)));
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setActive(Math.floor(Math.random() * Math.max(images.length, 1)));
  }, [images]);

  useEffect(() => { setVideoFailed(false); }, [banner.player_url.join('|'), banner.player_enable]);

  // 轮播仅在 carousel.enable 开启时生效；关闭时每次刷新随机展示一张（文档默认行为）。
  useEffect(() => {
    if (!banner.carousel_enable || images.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % images.length);
    }, banner.interval);
    return () => window.clearInterval(timer);
  }, [banner.carousel_enable, images.length, banner.interval]);

  const subtitles = banner.subtitles.length ? banner.subtitles : (tagline ? [tagline] : []);
  const transitionClass = `is-${banner.transition}`;
  const position = banner.mode === 'fullscreen' ? banner.fullscreen_position : banner.position;
  const showWaves = (isMobile ? banner.waves_mobile : banner.waves_desktop) && (variant !== 'post');
  const showGradient = !showWaves && (isMobile ? banner.gradient_mobile : banner.gradient_desktop);
  const showVideo = banner.player_enable && !videoFailed && banner.player_url.length > 0;

  return (
    <section
      className={`ff-banner${variant === 'home' ? ' is-home' : ''}${banner.mode === 'fullscreen' ? ' is-fullscreen' : ''} effect-${banner.transition}`}
      style={{ ['--banner-dim' as string]: banner.dim_opacity }}
      aria-label={variant === 'home' ? '站点横幅' : '页面横幅'}
    >
      {showVideo ? (
        <WallpaperVideo
          urls={banner.player_url}
          mode={banner.player_mode}
          playing={videoPlaying}
          className="ff-banner-video"
          onAllFailed={() => setVideoFailed(true)}
        />
      ) : (
        images.map((src, index) => (
          <div
            key={src}
            className={`ff-banner-slide${index === active ? ' is-active' : ''} ${transitionClass}`}
            aria-hidden={index !== active}
          >
            <img
              src={src}
              alt=""
              loading={index === 0 ? 'eager' : 'lazy'}
              style={{ objectPosition: position }}
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
            />
          </div>
        ))
      )}
      {!images.length && !showVideo && <div className="ff-banner-plain-bg" />}
      <div className="ff-banner-dim" />

      <div className="ff-banner-content">
        {variant === 'home' && banner.home_text_enable && (
          <>
            <h1 className="ff-banner-title" style={{ fontSize: banner.title_size, fontFamily: 'var(--font-banner-title)' }}>
              {banner.title || tagline}
            </h1>
            <Typewriter
              lines={subtitles}
              enabled={banner.typewriter}
              speed={banner.typewriter_speed}
              deleteSpeed={banner.typewriter_delete_speed}
              pauseTime={banner.typewriter_pause_time}
              fontSize={banner.subtitle_size}
            />
            {banner.links_enable && banner.links.length > 0 && (
              <div className="ff-banner-links">
                {banner.links.map((link) => (
                  <BannerLink key={link.name} link={link} />
                ))}
              </div>
            )}
          </>
        )}

        {variant === 'home' && !banner.home_text_enable && showVideo && <div style={{ minHeight: '30vh' }} />}

        {variant === 'page' && pageTitle && (
          <>
            <h1 className="ff-banner-title" style={{ fontFamily: 'var(--font-banner-title)' }}>{pageTitle}</h1>
            <div className="ff-banner-subtitle" style={{ fontSize: banner.subtitle_size }}>{navbarTitle} · {tagline}</div>
          </>
        )}

        {variant === 'post' && meta && (
          <div className="ff-banner-post">
            <h1 style={{ fontFamily: 'var(--font-banner-title)' }}>{meta.title}</h1>
            {banner.post_info_mode === 'description' ? (
              meta.description && <p className="ff-banner-post-desc">{meta.description}</p>
            ) : (
              <div className="ff-banner-post-meta">
                {meta.published && (
                  <span>
                    <FfIcon name="calendar" size={15} />
                    <time dateTime={meta.published}>发布于 {formatDate(meta.published, 'YYYY-MM-DD')}</time>
                  </span>
                )}
                {meta.updated && (
                  <span>
                    <FfIcon name="edit" size={15} />
                    更新于 {formatDate(meta.updated, 'YYYY-MM-DD')}
                  </span>
                )}
                {typeof meta.words === 'number' && (
                  <span><FfIcon name="edit" size={15} />{meta.words} 字</span>
                )}
                {typeof meta.minutes === 'number' && (
                  <span><FfIcon name="clock" size={15} />{meta.minutes} 分钟阅读</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {variant === 'home' && images.length > 1 && !showVideo && (
        <div className="ff-banner-dots" aria-label="切换横幅图片">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              className={`ff-banner-dot${index === active ? ' is-active' : ''}`}
              aria-label={`切换到第 ${index + 1} 张壁纸`}
              aria-current={index === active}
              onClick={() => setActive(index)}
            />
          ))}
        </div>
      )}

      {variant === 'home' && (
        <a className="ff-scroll-down" href="#main-content" aria-label="滚动到正文">
          <FfIcon name="chevronDown" size={20} />
          <span>SCROLL</span>
        </a>
      )}

      {showWaves ? (
        <div className="ff-banner-waves" aria-hidden="true">
          <svg className="ff-wave-svg is-back" viewBox="0 0 2880 120" preserveAspectRatio="none">
            <path d="M0,64 C360,110 720,10 1080,52 C1440,94 1800,108 2160,62 C2520,16 2700,40 2880,64 L2880,120 L0,120 Z" fill="currentColor" />
          </svg>
          <svg className="ff-wave-svg is-front" viewBox="0 0 2880 120" preserveAspectRatio="none">
            <path d="M0,80 C480,20 960,118 1440,72 C1920,26 2400,110 2880,68 L2880,120 L0,120 Z" fill="currentColor" />
          </svg>
        </div>
      ) : (
        showGradient && <div className="ff-banner-gradient" style={{ height: banner.gradient_height }} />
      )}
    </section>
  );
}
