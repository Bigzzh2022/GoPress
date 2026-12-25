import { useEffect, useRef, useState } from 'react';

/**
 * 背景视频播放器：支持单个或多个视频地址、顺序/随机切换、出错自动跳到下一视频，
 * 全部视频加载失败时通知父组件回退静态壁纸。
 */
export function WallpaperVideo({
  urls,
  mode,
  playing,
  className = '',
  onAllFailed,
}: {
  urls: string[];
  mode: 'order' | 'random';
  playing: boolean;
  className?: string;
  onAllFailed?: () => void;
}) {
  const cleanUrls = urls.filter((u) => u && u.trim());
  const [idx, setIdx] = useState(0);
  const failedRef = useRef<Set<number>>(new Set());
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    failedRef.current = new Set();
    setIdx(0);
  }, [cleanUrls.join('|')]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) v.play().catch(() => { /* 浏览器策略拒绝时保持静音首帧 */ });
    else v.pause();
  }, [playing, idx]);

  if (!cleanUrls.length) return null;
  const src = cleanUrls[idx % cleanUrls.length];

  const goNext = () => {
    if (cleanUrls.length < 2) {
      // 单视频循环播放交给 loop 属性处理；若加载失败已触发 onError。
      return;
    }
    if (mode === 'random') {
      let next = Math.floor(Math.random() * cleanUrls.length);
      if (next === idx) next = (next + 1) % cleanUrls.length;
      setIdx(next);
    } else {
      setIdx((idx + 1) % cleanUrls.length);
    }
  };

  return (
    <video
      ref={videoRef}
      key={src}
      className={`ff-wallpaper-video ${className}`}
      src={src}
      muted
      playsInline
      autoPlay={playing}
      loop={cleanUrls.length <= 1}
      onEnded={goNext}
      onError={() => {
        failedRef.current.add(idx);
        if (failedRef.current.size >= cleanUrls.length) {
          onAllFailed?.();
        } else {
          // 自动尝试下一个未失败视频
          let next = (idx + 1) % cleanUrls.length;
          let guard = 0;
          while (failedRef.current.has(next) && guard < cleanUrls.length) {
            next = (next + 1) % cleanUrls.length;
            guard += 1;
          }
          setIdx(next);
        }
      }}
    />
  );
}
