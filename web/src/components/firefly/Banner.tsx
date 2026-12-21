import { useEffect, useMemo, useState } from 'react';
import { defaultThemeConfig } from '../../config/firefly';
import { useSiteConfig } from '../../config/site-context';
import type { ThemeSocialLink } from '../../types';
import { formatDate } from '../../utils/firefly';
import { FfIcon, type IconName } from './Icon';

export interface BannerMeta {
  title: string;
  description?: string;
  published?: string | null;
  words?: number;
  minutes?: number;
  image?: string;
}

interface BannerProps {
  variant: 'home' | 'post' | 'page';
  pageTitle?: string;
  meta?: BannerMeta | null;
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
  const href = link.icon === 'mail' && contactEmail && (!link.url || link.url === 'mailto:')
    ? `mailto:${contactEmail}`
    : link.url;
  const content = (
    <>
      <FfIcon name={link.icon as IconName} size={16} />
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
      >
        {content}
      </a>
    );
  }
  return (
    <a className="ff-banner-link" href={href} aria-label={link.name}>
      {content}
    </a>
  );
}

function Typewriter({ lines, enabled }: { lines: string[]; enabled: boolean }) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!lines.length) return;
    if (!enabled) {
      setText(lines[Math.floor(Math.random() * lines.length)]);
      return;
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
          timer = window.setTimeout(tick, 2000);
          return;
        }
        timer = window.setTimeout(tick, 100);
        return;
      }
      charIndex -= 1;
      setText(current.slice(0, charIndex));
      if (charIndex <= 0) {
        deleting = false;
        lineIndex = (lineIndex + 1) % lines.length;
        timer = window.setTimeout(tick, 320);
        return;
      }
      timer = window.setTimeout(tick, 50);
    };

    timer = window.setTimeout(tick, 420);
    return () => window.clearTimeout(timer);
  }, [lines, enabled]);

  return (
    <div className="ff-banner-subtitle" aria-live="off">
      {text}
      <span className="ff-typewriter-caret" aria-hidden="true" />
    </div>
  );
}

export function Banner({ variant, pageTitle, meta }: BannerProps) {
  const { theme, tagline, navbarTitle } = useSiteConfig();
  const banner = theme.banner;
  const isMobile = useMediaQuery('(max-width: 767px)');
  const images = useMemo(() => {
    const configured = isMobile ? banner.mobile : banner.desktop;
    if (configured.length) return configured;
    return isMobile ? defaultThemeConfig.banner.mobile : defaultThemeConfig.banner.desktop;
  }, [banner.mobile, banner.desktop, isMobile]);
  const [active, setActive] = useState(() => Math.floor(Math.random() * Math.max(images.length, 1)));

  useEffect(() => {
    setActive(Math.floor(Math.random() * Math.max(images.length, 1)));
  }, [images]);

  useEffect(() => {
    if (images.length < 2) return;
    const timer = window.setInterval(() => {
      setActive((current) => (current + 1) % images.length);
    }, banner.interval);
    return () => window.clearInterval(timer);
  }, [images.length, banner.interval]);

  const subtitles = useMemo(
    () => (banner.subtitles.length ? banner.subtitles : [tagline]),
    [banner.subtitles, tagline],
  );
  const zoom = banner.transition === 'zoom';

  return (
    <section
      className={`ff-banner${variant === 'home' ? ' is-home' : ''}`}
      style={{ ['--banner-dim' as string]: banner.dim_opacity }}
      aria-label={variant === 'home' ? '站点横幅' : '页面横幅'}
    >
      {images.map((src, index) => (
        <div
          key={src}
          className={`ff-banner-slide${index === active ? ' is-active' : ''}${zoom ? ' is-zoom' : ''}`}
          aria-hidden={index !== active}
        >
          <img src={src} alt="" loading={index === 0 ? 'eager' : 'lazy'} />
        </div>
      ))}
      <div className="ff-banner-dim" />

      <div className="ff-banner-content">
        {variant === 'home' && (
          <>
            <h1 className="ff-banner-title">
              {banner.title || tagline}
            </h1>
            <Typewriter lines={subtitles} enabled={banner.typewriter} />
            {!!theme.social_links.length && (
              <div className="ff-banner-links">
                {theme.social_links.map((link) => (
                  <BannerLink key={link.name} link={link} />
                ))}
              </div>
            )}
          </>
        )}

        {variant === 'page' && pageTitle && (
          <>
            <h1 className="ff-banner-title">{pageTitle}</h1>
            <div className="ff-banner-subtitle">{navbarTitle} · {tagline}</div>
          </>
        )}

        {variant === 'post' && meta && (
          <div className="ff-banner-post">
            <h1>{meta.title}</h1>
            {meta.description && <p className="ff-banner-post-desc">{meta.description}</p>}
            <div className="ff-banner-post-meta">
              {meta.published && (
                <span>
                  <FfIcon name="calendar" size={15} />
                  <time dateTime={meta.published}>{formatDate(meta.published, 'YYYY 年 M 月 D 日')}</time>
                </span>
              )}
              {typeof meta.words === 'number' && (
                <span>
                  <FfIcon name="edit" size={15} />
                  {meta.words} 字
                </span>
              )}
              {typeof meta.minutes === 'number' && (
                <span>
                  <FfIcon name="clock" size={15} />
                  {meta.minutes} 分钟阅读
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {variant === 'home' && images.length > 1 && (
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

      <div className="ff-banner-gradient" />
    </section>
  );
}
