import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSiteConfig } from '../../config/site-context';
import type { Live2DModuleConfig, SpineModuleConfig } from '../../types';

function svgIconDataUri(action: string): string {
  const paths: Record<string, string> = {
    home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    scrollToTop: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    switchModel: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>',
    github: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.58 9.58 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/>',
  };
  const inner = paths[action] || '<circle cx="12" cy="12" r="7"/>';
  const stroke = action === 'github' ? '' : " stroke='#555' stroke-width='2' fill='none' stroke-linecap='round' stroke-linejoin='round'";
  const fill = action === 'github' ? " fill='#555'" : " fill='none'";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='24' height='24'${fill}${stroke}>${inner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function useViewportWidth() {
  const [w, setW] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return w;
}

type Oml2dInstance = {
  onStageSlideIn: (fn: () => void) => void;
  tipsMessage: (message: string, duration: number, priority: number) => void;
  loadNextModel: () => Promise<void>;
  stageSlideIn: () => Promise<void>;
  stageSlideOut: () => Promise<void>;
  stopTipsIdle: () => void;
  clearTips: () => void;
};

function runMenuAction(action: string, api: Oml2dInstance, navigate: (to: string) => void, sleepState: { sleeping: boolean }) {
  switch (action) {
    case 'home':
      navigate('/');
      break;
    case 'scrollToTop':
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'sleep':
      if (sleepState.sleeping) void api.stageSlideIn();
      else void api.stageSlideOut();
      sleepState.sleeping = !sleepState.sleeping;
      break;
    case 'switchModel':
      void api.loadNextModel();
      break;
    case 'github':
      window.open('https://github.com/Bigzzh2022/GoPress', '_blank', 'noopener,noreferrer');
      break;
    default:
      break;
  }
}

function Live2DMount({ cfg }: { cfg: Live2DModuleConfig }) {
  const viewportWidth = useViewportWidth();
  const navigate = useNavigate();
  const [statusMsg, setStatusMsg] = useState('');
  const sleepRef = useRef({ sleeping: false });
  const hiddenByViewport = cfg.responsive.hideOnMobile && viewportWidth <= cfg.responsive.mobileBreakpoint;

  const modelSignature = JSON.stringify(cfg.models);

  useEffect(() => {
    if (!cfg.enable || hiddenByViewport) return undefined;
    const models = cfg.models.filter((m) => m.path && m.path.trim());
    if (!models.length) return undefined;

    let cancelled = false;
    let container: HTMLDivElement | null = null;
    let instance: Oml2dInstance | null = null;
    const timers: number[] = [];
    const pixiRef: { current?: { destroy?: (opts?: unknown) => void } } = {};

    import('oh-my-live2d')
      .then((mod) => {
        if (cancelled) return;
        container = document.createElement('div');
        container.className = 'ff-oml2d-container';
        container.style.zIndex = String(cfg.zIndex);
        document.body.appendChild(container);

        const menuActionHandler = (action: string) => (api: Oml2dInstance) => {
          runMenuAction(action, api, navigate, sleepRef.current);
        };
        const toMenuItems = (items: { icon: string; label: string; action: string }[]) =>
          items.map((item, i) => ({
            id: `ff-${item.action}-${i}`,
            title: item.label || item.action,
            icon: svgIconDataUri(item.action),
            onClick: menuActionHandler(item.action),
          }));

        const size = { width: `${cfg.size.width}px`, height: `${cfg.size.height}px` };
        const tipsStyle: Record<string, string> = {
          transform: `translate(${cfg.tips.offset.x}px, ${cfg.tips.offset.y}px)`,
          ...(cfg.tips.enable ? {} : { display: 'none' }),
        };

        instance = mod.loadOml2d({
          dockedPosition: cfg.position === 'bottom-right' ? 'right' : 'left',
          mobileDisplay: false,
          primaryColor: cfg.primaryColor,
          transitionTime: cfg.transitionDuration,
          stageStyle: { ...size },
          parentElement: container,
          models: models.map((m, i) => ({
            name: `model-${i}`,
            path: m.path,
            scale: m.scale,
            position: [m.x, m.y] as [number, number],
            volume: m.volume,
            stageStyle: size,
          })),
          menus: {
            items: ((defaultItems: unknown[]) => [
              ...(cfg.menus.items.length ? toMenuItems(cfg.menus.items) : (defaultItems as never[])),
              ...toMenuItems(cfg.menus.extraItems),
            ]) as never,
          },
          tips: {
            style: tipsStyle as never,
            idleTips: {
              wordTheDay: false,
              message: cfg.tips.enable ? cfg.tips.messages : [],
              duration: cfg.tips.duration,
              interval: cfg.tips.interval,
            },
            copyTips: { message: [] },
          },
          // 入场过渡类型通过 CSS 类在容器上区分（slide 滑入为库内建行为；fade 淡入淡出附加类名）。
        } as never);

        const inst = instance as unknown as Oml2dInstance & {
          pixiApp?: { destroy?: (opts?: unknown) => void };
        };
        pixiRef.current = inst.pixiApp;

        if (cfg.transitionType === 'fade' && container) {
          container.style.animation = `ff-live2d-fade ${Math.max(cfg.transitionDuration, 100)}ms ease`;
        }

        // 欢迎气泡：首次入场后随机展示一条 welcomeMessage。
        let welcomed = false;
        inst.onStageSlideIn(() => {
          if (welcomed || !cfg.tips.enable || !cfg.tips.welcomeMessage.length) return;
          welcomed = true;
          const msg = cfg.tips.welcomeMessage[Math.floor(Math.random() * cfg.tips.welcomeMessage.length)];
          const t = window.setTimeout(() => {
            if (!cancelled) inst.tipsMessage(msg, cfg.tips.duration, 3);
          }, 400);
          timers.push(t);
        });
        setStatusMsg('');
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStatusMsg('Live2D 运行时加载失败：' + (err instanceof Error ? err.message : '未知错误'));
        }
      });

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      try {
        instance?.stopTipsIdle();
        instance?.clearTips();
      } catch { /* ignore */ }
      try {
        // 释放 WebGL 上下文防止切换模型配置后 GPU 资源泄露。
        pixiRef.current?.destroy?.(true);
      } catch { /* ignore */ }
      container?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cfg.enable, hiddenByViewport, modelSignature, cfg.position, cfg.size.width, cfg.size.height,
    cfg.primaryColor, cfg.transitionDuration, cfg.transitionType, cfg.zIndex,
    JSON.stringify(cfg.menus), JSON.stringify(cfg.tips),
  ]);

  if (!cfg.enable || hiddenByViewport || !cfg.models.some((m) => m.path.trim())) return null;
  return statusMsg ? <div className="ff-pio-error-badge" role="status" title={statusMsg}>看板娘加载失败</div> : null;
}

function SpineMount({ cfg }: { cfg: SpineModuleConfig }) {
  const viewportWidth = useViewportWidth();
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<{
    setAnimation: (name: string, loop?: boolean) => unknown;
    play: () => void;
    dispose: () => void;
  } | null>(null);
  const [bubble, setBubble] = useState('');
  const [error, setError] = useState('');
  const bubbleTimer = useRef<number | null>(null);
  const hiddenByViewport = cfg.responsive.hideOnMobile && viewportWidth <= cfg.responsive.mobileBreakpoint;

  useEffect(() => {
    if (!cfg.enable || hiddenByViewport || !cfg.model.path) return undefined;
    const host = hostRef.current;
    if (!host) return undefined;
    let cancelled = false;
    let player: { dispose: () => void } | null = null;
    const timers: number[] = [];

    import('@esotericsoftware/spine-player')
      .then((mod) => {
        if (cancelled || !host) return;
        host.innerHTML = '';
        const atlasUrl = cfg.model.path.replace(/\.json$/i, '.atlas');
        try {
          const instance = new mod.SpinePlayer(host, {
            jsonUrl: cfg.model.path,
            atlasUrl,
            scale: cfg.model.scale,
            showControls: false,
            showLoading: false,
            alpha: true,
            preserveDrawingBuffer: true,
            backgroundColor: '00000000',
            interactive: false,
            success: (p: { setAnimation: (n: string, loop?: boolean) => unknown; play: () => void; skeleton?: { data?: { animations?: { name: string }[] } } }) => {
              if (cancelled) return;
              playerRef.current = p as never;
              try {
                p.play();
                const initialIdle = cfg.interactive.idleAnimations[0] || p.skeleton?.data?.animations?.[0]?.name;
                if (initialIdle) p.setAnimation(initialIdle, true);
              } catch { /* ignore */ }
            },
            error: (_p: unknown, msg: string) => {
              if (!cancelled) setError(msg || 'Spine 模型加载失败');
            },
          } as never);
          player = instance as unknown as { dispose: () => void };
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Spine 初始化失败');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError('Spine 运行时加载失败：' + (err instanceof Error ? err.message : ''));
      });

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearInterval(t));
      if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
      try { player?.dispose(); } catch { /* ignore */ }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.enable, hiddenByViewport, cfg.model.path, cfg.model.scale]);

  // 待机动画轮播（在模型加载成功后由 interval 周期检查并播放）。
  useEffect(() => {
    if (!cfg.enable || !cfg.interactive.enabled || !cfg.interactive.idleAnimations.length) return undefined;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !cfg.interactive.idleAnimations.length) return;
      const list = cfg.interactive.idleAnimations;
      const pick = list[Math.floor(Math.random() * list.length)];
      try { p.setAnimation(pick, true); } catch { /* ignore */ }
    }, Math.max(1000, cfg.interactive.idleInterval));
    return () => window.clearInterval(timer);
  }, [cfg.enable, cfg.interactive.enabled, cfg.interactive.idleInterval, cfg.interactive.idleAnimations.join('|')]);

  if (!cfg.enable || hiddenByViewport) return null;

  const onClick = () => {
    if (!cfg.interactive.enabled) return;
    const p = playerRef.current;
    if (p && cfg.interactive.clickAnimations.length) {
      const list = cfg.interactive.clickAnimations;
      try { p.setAnimation(list[Math.floor(Math.random() * list.length)], false); } catch { /* ignore */ }
      const fallbackIdle = cfg.interactive.idleAnimations[0];
      if (fallbackIdle) {
        if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
        bubbleTimer.current = window.setTimeout(() => {
          try { playerRef.current?.setAnimation(fallbackIdle, true); } catch { /* ignore */ }
        }, Math.max(800, cfg.interactive.messageDisplayTime));
      }
    }
    if (cfg.interactive.clickMessages.length) {
      const msgs = cfg.interactive.clickMessages;
      setBubble(msgs[Math.floor(Math.random() * msgs.length)]);
      if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
      bubbleTimer.current = window.setTimeout(() => setBubble(''), cfg.interactive.messageDisplayTime);
    }
  };

  const pos = cfg.position;
  const offsetX = pos.offsetX;
  const offsetY = pos.offsetY;
  const positionStyle: React.CSSProperties = {
    position: 'fixed',
    width: `${cfg.size.width}px`,
    height: `${cfg.size.height}px`,
    zIndex: cfg.zIndex,
    opacity: cfg.opacity,
    ...(pos.corner.includes('left') ? { left: `${24 + offsetX}px` } : { right: `${24 - offsetX}px` }),
    ...(pos.corner.startsWith('top') ? { top: `${24 + offsetY}px` } : { bottom: `${24 - offsetY}px` }),
  };

  return (
    <div className={`ff-spine-wrapper${cfg.interactive.enabled ? ' is-clickable' : ''}`} style={positionStyle} onClick={onClick}>
      {bubble && <div className="ff-pio-bubble">{bubble}</div>}
      {error ? (
        <div className="ff-spine-error" title={error} onClick={(e) => { e.stopPropagation(); setError(''); }}>模型加载失败（点击关闭）</div>
      ) : null}
      <div ref={hostRef} className="ff-spine-canvas-host" style={{ transform: `translate(${cfg.model.x}px, ${cfg.model.y}px)`, width: '100%', height: '100%' }} />
    </div>
  );
}

/** 看板娘挂载入口：Live2D 与 Spine 二选一（Live2D 开启时优先渲染 Live2D）。 */
export function PioWidgets() {
  const { theme } = useSiteConfig();
  if (theme.live2d.enable) return <Live2DMount cfg={theme.live2d} />;
  if (theme.spine.enable) return <SpineMount cfg={theme.spine} />;
  return null;
}
