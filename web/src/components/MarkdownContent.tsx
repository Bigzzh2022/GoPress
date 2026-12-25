import { isValidElement, useMemo, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import type { Components } from 'react-markdown';
import { useSiteConfig } from '../config/site-context';
import { headingId, nodeText } from '../utils/markdown';
import { languageBrandColors, resolveCodePalette, shouldNoReferrer } from '../utils/images';
import {
  createMarkdownPlugin,
  preprocessContainers,
  preprocessSpoilers,
  preprocessVideoIframes,
} from '../utils/markdown-plugins';
import { MermaidBlock } from './markdown/MermaidBlock';
import { PlantUmlBlock } from './markdown/PlantUmlBlock';
import { GitHubRepoCard } from './markdown/GitHubRepoCard';

const calloutLabels: Record<string, string> = {
  note: '提示', tip: '建议', info: '信息', warning: '警告', caution: '注意', important: '重要',
  danger: '危险', success: '成功', failure: '失败', question: '疑问',
};

function Spoiler({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      className={`ff-spoiler${revealed ? ' is-revealed' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={revealed ? '隐藏剧透文本' : '点击显示剧透文本'}
      onClick={() => setRevealed((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((v) => !v);
        }
      }}
    >
      {children}
    </span>
  );
}

function CalloutBlock(props: Record<string, unknown>) {
  const dataType = String(props['data-type'] ?? 'note').toLowerCase();
  const title = String(props['data-title'] ?? calloutLabels[dataType] ?? dataType.toUpperCase());
  const collapsible = String(props['data-collapsible'] ?? '');
  const theme = String(props['data-callout-theme'] ?? 'github');
  const colorKey = ['note', 'info'].includes(dataType)
    ? 'note' : dataType === 'tip' || dataType === 'success' ? 'tip'
      : dataType === 'warning' || dataType === 'caution' ? 'warning' : dataType === 'important' || dataType === 'danger' || dataType === 'failure' ? 'danger' : 'note';

  if (collapsible) {
    return (
      <details className={`md-callout md-callout-${colorKey} is-collapsible`} data-callout-type={dataType} data-callout-style={theme} open={collapsible === 'open'}>
        <summary className="md-callout-title">{title}</summary>
        <div className="md-callout-body">{props.children as ReactNode}</div>
      </details>
    );
  }
  return (
    <div className={`md-callout md-callout-${colorKey}`} data-callout-type={dataType} data-callout-style={theme}>
      <div className="md-callout-title">{title}</div>
      <div className="md-callout-body">{props.children as ReactNode}</div>
    </div>
  );
}

function CodeSurface({ children }: ComponentPropsWithoutRef<'pre'>) {
  const { theme, resolvedMode } = useSiteConfig();
  const cfg = theme.code_block;
  const [copied, setCopied] = useState(false);

  const codeProps = isValidElement(children)
    ? (children.props as { className?: string; children?: ReactNode })
    : { className: '', children };
  const className = codeProps.className || '';
  const langMatch = className.match(/language-([\w+-]+)/i);
  const lang = langMatch ? langMatch[1].toLowerCase() : '';
  const rawCode = useMemo(() => {
    const text = nodeText(codeProps.children);
    return text.endsWith('\n') ? text.slice(0, -1) : text;
  }, [codeProps.children]);
  const lineCount = rawCode ? rawCode.split('\n').length : 1;

  const isMermaid = lang === 'mermaid' && theme.mermaid.enable;
  const isPlantUml = lang === 'plantuml' && theme.plantuml.enable;

  const collapsible = cfg.pluginCollapsible;
  const canCollapse = !isMermaid && !isPlantUml && collapsible.enable && lineCount > collapsible.lineThreshold;
  const [collapsed, setCollapsed] = useState(Boolean(collapsible.defaultCollapsed));

  if (isMermaid) return <MermaidBlock code={rawCode} />;
  if (isPlantUml) return <PlantUmlBlock code={rawCode} />;

  const palette = resolveCodePalette(resolvedMode === 'dark' ? cfg.darkTheme : cfg.lightTheme, resolvedMode === 'dark');
  const copy = async () => {
    if (!rawCode) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 剪贴板不可用时用户仍可手动复制
    }
  };

  const logoMeta = languageBrandColors[lang];
  const logoExcluded = cfg.pluginLanguageLogo.excludedLangs.some((item) => item.toLowerCase() === lang);
  const showLogo = !isMermaid && !isPlantUml && cfg.pluginLanguageLogo.enable && lang && !logoExcluded;
  const logoColorMode = cfg.pluginLanguageLogo.color;
  const logoStyle: React.CSSProperties = {
    color: logoColorMode === 'original' && logoMeta
      ? logoMeta.color
      : logoColorMode.startsWith('#') ? logoColorMode : undefined,
  };


  return (
    <div
      className={`md-code-block ff-code-surface${collapsed && canCollapse ? ' is-collapsed' : ''}`}
      style={{
        '--code-bg': palette.bg,
        '--code-fg': palette.fg,
        '--code-border': palette.border,
        '--code-comment': palette.comment,
        fontFamily: theme.font.codeFont && theme.font.codeFont !== 'system' ? `var(${theme.font.codeFont}, monospace)` : undefined,
      } as React.CSSProperties}
    >
      {(
        <div className="md-code-head">
          <span className="md-code-lang">{cfg.pluginLanguageBadge.enable || lang ? (lang || 'text') : ''}</span>
          <div className="md-code-actions">
            {canCollapse && (
              <button
                type="button"
                className="md-code-collapse"
                aria-expanded={!collapsed}
                onClick={() => setCollapsed((v) => !v)}
              >
                {collapsed ? `展开代码（共 ${lineCount} 行）` : '收起代码'}
              </button>
            )}
            <button type="button" className="md-code-copy" onClick={copy} aria-label="复制代码">
              {copied ? '已复制' : '复制'}
            </button>
          </div>
        </div>
      )}
      <div
        className="md-code-body"
        style={canCollapse && collapsed ? { maxHeight: `${collapsible.previewLines * 1.75 + 1.5}em` } : undefined}
      >
        <pre className={lang ? `hljs language-${lang}` : 'hljs'}>{children}</pre>
      </div>
      {canCollapse && collapsed && <div className="md-code-fade" aria-hidden="true" />}
      {showLogo && (
        <span
          className={`md-lang-logo is-${logoColorMode === 'theme' ? 'theme' : 'plain'}`}
          style={logoStyle}
          aria-hidden="true"
          title={lang}
        >
          {logoMeta?.short ?? lang.slice(0, 3).toUpperCase()}
        </span>
      )}
    </div>
  );
}

export function MarkdownContent({ content, className = 'article-body' }: { content: string; className?: string }) {
  const { theme, resolvedMode } = useSiteConfig();
  const processed = useMemo(() => {
    const withCallouts = preprocessContainers(content || '', {
      theme: theme.callout_theme,
      pythonAdmonitions: theme.python_admonitions,
    });
    return preprocessSpoilers(preprocessVideoIframes(withCallouts));
  }, [content, theme.callout_theme, theme.python_admonitions]);

  const remarkPlugin = useMemo(
    () => createMarkdownPlugin({ theme: theme.callout_theme, pythonAdmonitions: theme.python_admonitions }),
    [theme.callout_theme, theme.python_admonitions],
  );

  const components = useMemo(() => ({
    pre: CodeSurface,
    h2: ({ children }: { children?: ReactNode }) => <h2 id={headingId(nodeText(children))}>{children}</h2>,
    h3: ({ children }: { children?: ReactNode }) => <h3 id={headingId(nodeText(children))}>{children}</h3>,
    a: ({ href = '', children }: { href?: string; children?: ReactNode }) => {
      if (href === '#ff-spoiler') return <Spoiler>{children}</Spoiler>;
      const external = /^https?:\/\//.test(href);
      return (
        <a href={defaultUrlTransform(href)} target={external ? '_blank' : undefined} rel={external ? 'noreferrer noopener' : undefined}>
          {children}
        </a>
      );
    },
    img: ({ src, alt }: { src?: string; alt?: string }) => {
      const srcStr = typeof src === 'string' ? src : '';
      return (
        <img
          src={srcStr}
          alt={alt || ''}
          loading="lazy"
          referrerPolicy={shouldNoReferrer(srcStr, theme.no_referrer_domains) ? 'no-referrer' : undefined}
        />
      );
    },
    input: ({ checked, type, ...props }: ComponentPropsWithoutRef<'input'>) => type === 'checkbox'
      ? <input {...props} type="checkbox" checked={checked} readOnly disabled aria-label="任务列表项" />
      : <input {...props} type={type} readOnly />,
    'ff-callout': (props: Record<string, unknown>) => (
      <CalloutBlock {...props} data-callout-theme={theme.callout_theme} />
    ),
    'ff-spoiler': ({ children }: { children?: ReactNode }) => <Spoiler>{children}</Spoiler>,
    'ff-github-card': (props: Record<string, unknown>) => <GitHubRepoCard repo={String(props['data-repo'] ?? '')} />,
    'ff-video-embed': (props: Record<string, unknown>) => {
      const src = String(props['data-src'] ?? '');
      if (!src) return null;
      return (
        <div className="ff-video-embed">
          <iframe
            src={src}
            title="嵌入式视频"
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          />
        </div>
      );
    },
  }) as unknown as Components, [theme.callout_theme, theme.no_referrer_domains]);

  return (
    <div className={className} data-testid="markdown-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkPlugin]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false, strict: false }],
          [rehypeHighlight, { detect: false, ignoreMissing: true }],
        ]}
        components={components}
        skipHtml
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
