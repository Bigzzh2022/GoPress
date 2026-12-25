import { useEffect, useRef } from 'react';
import { useSiteConfig } from '../../config/site-context';

interface Petal {
  x: number;
  y: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  vx: number;
  vy: number;
  crossings: number;
  maxCrossings: number;
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

/** 樱花飘落 Canvas 特效：尺寸、透明度、速度、层级与越界循环次数全部读取后台配置。 */
export function SakuraCanvas({ active }: { active: boolean }) {
  const { theme } = useSiteConfig();
  const cfg = theme.sakura;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active || !cfg.enable) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let raf = 0;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = Math.max(1, Math.min(200, Math.round(cfg.sakuraNum)));
    const petals: Petal[] = [];
    const spawn = (initial: boolean, crossings = 0): Petal => ({
      x: rand(0, width + 120) - 60,
      y: initial ? rand(-height * 0.5, height) : rand(-120, -20),
      size: rand(cfg.size.min, cfg.size.max) * 9,
      alpha: rand(cfg.opacity.min, cfg.opacity.max),
      angle: rand(0, Math.PI * 2),
      spin: cfg.speed.rotation * (Math.random() > 0.5 ? 1 : -1) * rand(0.6, 1.4),
      vx: rand(cfg.speed.horizontal.min, cfg.speed.horizontal.max),
      vy: rand(cfg.speed.vertical.min, cfg.speed.vertical.max),
      crossings,
      maxCrossings: cfg.limitTimes < 0 ? Number.POSITIVE_INFINITY : cfg.limitTimes,
    });
    for (let i = 0; i < count; i += 1) petals.push(spawn(true));

    const drawPetal = (p: Petal) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.alpha;
      const s = p.size;
      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, '#ffd7e4');
      grad.addColorStop(1, '#ff9ec4');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.9, -s * 0.9, s * 1.1, s * 0.4, 0, s);
      ctx.bezierCurveTo(-s * 1.1, s * 0.4, -s * 0.9, -s * 0.9, 0, -s);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(3, (now - lastTime) / 16.67);
      lastTime = now;
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < petals.length; i += 1) {
        let p = petals[i];
        p.x += (p.vx + Math.sin(p.y * 0.012 + p.angle) * 0.4) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        const fadeZone = height * 0.12;
        if (height - p.y < fadeZone) {
          p.alpha = Math.max(0, p.alpha - cfg.speed.fadeSpeed * dt);
        }
        drawPetal(p);
        if (p.y > height + 30 || p.x < -80 || p.x > width + 80 || p.alpha <= 0) {
          p.crossings += 1;
          if (p.crossings > p.maxCrossings) {
            petals.splice(i, 1);
            i -= 1;
          } else {
            petals[i] = spawn(false, p.crossings);
          }
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(raf);
      } else {
        lastTime = performance.now();
        raf = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
    };
  }, [active, cfg.enable, cfg.sakuraNum, cfg.limitTimes, cfg.size.min, cfg.size.max, cfg.opacity.min, cfg.opacity.max, cfg.speed.horizontal.min, cfg.speed.horizontal.max, cfg.speed.vertical.min, cfg.speed.vertical.max, cfg.speed.rotation, cfg.speed.fadeSpeed]);

  if (!active || !cfg.enable) return null;
  return (
    <canvas
      ref={canvasRef}
      className="ff-sakura-canvas"
      style={{ zIndex: cfg.zIndex }}
      aria-hidden="true"
    />
  );
}
