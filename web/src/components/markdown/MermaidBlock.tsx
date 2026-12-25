import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { useSiteConfig } from '../../config/site-context';
import { DiagramModal } from './DiagramModal';

// 文档 mermaidConfig 主题名到 mermaid.js 主题与配色的映射。
const themePresets: Record<string, { theme: string; variables?: Record<string, string> }> = {
  'editor-light': { theme: 'default' },
  'gruvbox-light': { theme: 'base', variables: { primaryColor: '#fbf1c7', primaryTextColor: '#3c3836', primaryBorderColor: '#d79921', lineColor: '#7c6f64', secondaryColor: '#ebdbb2', tertiaryColor: '#f2e5bc' } },
  'ayu-light': { theme: 'base', variables: { primaryColor: '#f2f3f5', primaryTextColor: '#5c6166', primaryBorderColor: '#36a3d9', lineColor: '#687a9b', secondaryColor: '#e8f4fc' } },
  'editor-dark': { theme: 'dark' },
  'one-dark': { theme: 'base', variables: { primaryColor: '#282c34', primaryTextColor: '#abb2bf', primaryBorderColor: '#61afef', lineColor: '#61afef', secondaryColor: '#21252b', tertiaryColor: '#2c323a' } },
  'gruvbox-dark': { theme: 'base', variables: { primaryColor: '#282828', primaryTextColor: '#ebdbb2', primaryBorderColor: '#d79921', lineColor: '#bdae93', secondaryColor: '#3c3836', tertiaryColor: '#1d2021' } },
  'ayu-dark': { theme: 'base', variables: { primaryColor: '#0b0e14', primaryTextColor: '#bfbdb6', primaryBorderColor: '#39bae6', lineColor: '#59c2ff', secondaryColor: '#11151c' } },
};

let mermaidModulePromise: Promise<typeof import('mermaid')> | null = null;
function loadMermaid() {
  if (!mermaidModulePromise) mermaidModulePromise = import('mermaid');
  return mermaidModulePromise;
}

let renderSeq = 0;

export function MermaidBlock({ code }: { code: string }) {
  const { resolvedMode, theme } = useSiteConfig();
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [zoomOpen, setZoomOpen] = useState(false);
  const seqRef = useRef(0);

  const preset = useMemo(() => {
    const name = resolvedMode === 'dark' ? theme.mermaid.darkTheme : theme.mermaid.lightTheme;
    return themePresets[name] ?? (resolvedMode === 'dark' ? themePresets['editor-dark'] : themePresets['editor-light']);
  }, [resolvedMode, theme.mermaid.darkTheme, theme.mermaid.lightTheme]);

  useEffect(() => {
    let cancelled = false;
    seqRef.current += 1;
    const current = seqRef.current;
    renderSeq += 1;
    const id = `ffmmd-${renderSeq}-${current}`;
    loadMermaid()
      .then((mod) => {
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: preset.theme as never,
          themeVariables: preset.variables as never,
          flowchart: { htmlLabels: false },
        });
        return mermaid.render(id, code);
      })
      .then((res) => {
        if (cancelled || current !== seqRef.current) return;
        const cleaned = DOMPurify.sanitize(res.svg, {
          USE_PROFILES: { svg: true, svgFilters: true },
          ADD_TAGS: ['foreignObject'],
          ADD_ATTR: ['xmlns', 'dominant-baseline'],
        });
        setSvg(cleaned);
        setError('');
      })
      .catch((err: unknown) => {
        if (cancelled || current !== seqRef.current) return;
        // 清理 mermaid 渲染失败时可能残留的临时 DOM。
        document.getElementById('d' + id)?.remove();
        document.getElementById(id)?.remove();
        setSvg('');
        setError(err instanceof Error ? err.message : 'Mermaid 图表渲染失败');
      });
    return () => {
      cancelled = true;
    };
  }, [code, preset]);

  if (error || !svg) {
    return (
      <div className="md-diagram-fallback">
        {error && <p className="md-diagram-error" role="alert">Mermaid 渲染失败，已降级显示原始代码：{error.split('\n')[0]}</p>}
        <pre className="hljs"><code>{code}</code></pre>
      </div>
    );
  }

  return (
    <div className="ff-mermaid-block">
      <div className="ff-diagram-toolbar">
        <span>Mermaid 图表</span>
        <button type="button" className="ff-btn-regular is-small" onClick={() => setZoomOpen(true)}>全屏查看</button>
      </div>
      <div className="ff-mermaid-canvas" onClick={() => setZoomOpen(true)} dangerouslySetInnerHTML={{ __html: svg }} />
      <DiagramModal title="Mermaid 图表预览" open={zoomOpen} onClose={() => setZoomOpen(false)}>
        <div className="ff-mermaid-canvas is-modal" dangerouslySetInnerHTML={{ __html: svg }} />
      </DiagramModal>
    </div>
  );
}
