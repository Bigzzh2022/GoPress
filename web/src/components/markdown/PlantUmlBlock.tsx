import { useMemo, useState } from 'react';
import { useSiteConfig } from '../../config/site-context';
import { plantumlSvgUrl } from '../../utils/plantuml';
import { DiagramModal } from './DiagramModal';

export function PlantUmlBlock({ code }: { code: string }) {
  const { theme, resolvedMode } = useSiteConfig();
  const [failed, setFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const cfg = theme.plantuml;

  const lightUrl = useMemo(() => plantumlSvgUrl(cfg.server, code, cfg.lightTheme), [cfg.server, code, cfg.lightTheme]);
  const darkUrl = useMemo(
    () => (cfg.darkTheme !== cfg.lightTheme ? plantumlSvgUrl(cfg.server, code, cfg.darkTheme) : lightUrl),
    [cfg.server, code, cfg.darkTheme, cfg.lightTheme, lightUrl],
  );
  const src = resolvedMode === 'dark' ? darkUrl : lightUrl;

  if (failed) {
    return (
      <div className="md-diagram-fallback">
        <p className="md-diagram-error" role="alert">PlantUML 图源加载失败（可能网络受限或自建服务不可达），已降级显示原始代码。</p>
        <pre className="hljs"><code>{code}</code></pre>
      </div>
    );
  }

  return (
    <div className="ff-plantuml-block">
      <div className="ff-diagram-toolbar">
        <span>PlantUML 图表</span>
        <button type="button" className="ff-btn-regular is-small" onClick={() => setZoomOpen(true)}>放大查看</button>
      </div>
      <div className="ff-plantuml-canvas" onClick={() => setZoomOpen(true)}>
        <img src={src} alt="PlantUML 图表" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      </div>
      <DiagramModal title="PlantUML 图表预览" open={zoomOpen} onClose={() => setZoomOpen(false)}>
        <img src={src} alt="PlantUML 图表大图" referrerPolicy="no-referrer" style={{ maxWidth: 'none' }} />
      </DiagramModal>
    </div>
  );
}
