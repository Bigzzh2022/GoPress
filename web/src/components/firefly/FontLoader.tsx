import { useEffect } from 'react';
import { useSiteConfig } from '../../config/site-context';

const systemFontStack = "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";

function fontFamilyValue(cssVar: string, fallbackName: string, fallbacks: string[] = []): string {
  if (!cssVar || cssVar === 'system') return systemFontStack;
  const fb = fallbacks.length ? `, ${fallbacks.map((f) => (f.includes(' ') ? `'${f}'` : f)).join(', ')}` : '';
  return `var(${cssVar}, '${fallbackName}'${fb})`;
}

/**
 * 将 fontConfig 定义的 Google Fonts / Fontsource / 本地字体注入页面，并设置各区域字体 CSS 变量。
 */
export function FontLoader() {
  const { theme } = useSiteConfig();
  const cfg = theme.font;
  const fontsKey = JSON.stringify(cfg.fontsList);

  useEffect(() => {
    const links: HTMLLinkElement[] = [];
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-ff-fontfaces', '1');
    let faceCss = '';
    const vars: Record<string, string> = {};
    const defs = cfg.fontsList;

    for (const f of defs) {
      const weights = (f.weights?.length ? f.weights : ['400', '700']).map((w) => encodeURIComponent(String(w))).join(';');
      if (f.provider === 'google') {
        const family = encodeURIComponent(f.name.replace(/\s+/g, '+')).replace(/%2B/g, '+');
        const href = `https://fonts.googleapis.com/css2?family=${family}:wght@${weights}&display=${encodeURIComponent(f.display || 'swap')}`;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-ff-font-link', f.cssVariable);
        document.head.appendChild(link);
        links.push(link);
      } else if (f.provider === 'fontsource') {
        const slug = f.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://cdn.jsdelivr.net/npm/@fontsource/${slug}@latest/index.css`;
        link.setAttribute('data-ff-font-link', f.cssVariable);
        document.head.appendChild(link);
        links.push(link);
      } else if (f.provider === 'local' && f.src) {
        faceCss += `@font-face{font-family:'${f.name.replace(/'/g, '')}';src:url('${f.src.replace(/'/g, '%27')}') format('woff2');font-weight:100 900;font-style:normal;font-display:swap;}\n`;
      }
      vars[f.cssVariable] = `'${f.name.replace(/'/g, '')}'${(f.fallbacks || []).map((fb) => `, ${fb}`).join('')}`;
    }
    styleEl.textContent = faceCss;
    document.head.appendChild(styleEl);

    // 未在 fontsList 中单独定义的内置 --font-* 变量也给出 CSS 回退值，避免 var() 解析为空。
    for (const preset of ['--font-inter', '--font-jetbrains-mono', '--font-zen-maru-gothic', '--font-noto-sans-sc']) {
      if (!vars[preset]) {
        const names: Record<string, string> = {
          '--font-inter': 'Inter', '--font-jetbrains-mono': 'JetBrains Mono',
          '--font-zen-maru-gothic': 'Zen Maru Gothic', '--font-noto-sans-sc': 'Noto Sans SC',
        };
        vars[preset] = `'${names[preset]}', ${preset.includes('mono') ? 'monospace' : 'sans-serif'}`;
      }
    }

    const root = document.documentElement;
    const appliedVars: string[] = [];
    const setVar = (name: string, value: string) => {
      root.style.setProperty(name, value);
      appliedVars.push(name);
    };

    Object.entries(vars).forEach(([cssVar, value]) => setVar(cssVar, value));

    if (cfg.enable) {
      const globalStack = cfg.family.trim() || cfg.selected.map((s) => (s === 'system' ? systemFontStack : fontFamilyValue(s, s.replace(/^--font-/, '')))).join(', ');
      setVar('--font-global-body', globalStack || systemFontStack);
      const def = cfg.selected[0] || 'system';
      const defFb = def === 'system' ? systemFontStack : fontFamilyValue(def, def.replace(/^--font-/, ''));
      setVar('--font-banner-title', cfg.bannerTitleFont ? fontFamilyValue(cfg.bannerTitleFont, cfg.bannerTitleFont) : defFb);
      setVar('--font-banner-subtitle', cfg.bannerSubtitleFont ? fontFamilyValue(cfg.bannerSubtitleFont, cfg.bannerSubtitleFont) : defFb);
      setVar('--font-navbar-title', cfg.navbarTitleFont ? fontFamilyValue(cfg.navbarTitleFont, cfg.navbarTitleFont) : 'inherit');
      setVar('--font-code-custom', cfg.codeFont ? fontFamilyValue(cfg.codeFont, 'monospace') : 'monospace');
    } else {
      setVar('--font-global-body', systemFontStack);
      setVar('--font-banner-title', systemFontStack);
      setVar('--font-banner-subtitle', systemFontStack);
      setVar('--font-navbar-title', 'inherit');
      setVar('--font-code-custom', 'monospace');
    }

    return () => {
      links.forEach((l) => l.remove());
      styleEl.remove();
      appliedVars.forEach((v) => root.style.removeProperty(v));
    };
  }, [cfg.enable, cfg.family, cfg.selected.join('|'), cfg.bannerTitleFont, cfg.bannerSubtitleFont, cfg.navbarTitleFont, cfg.codeFont, fontsKey]);

  return null;
}
