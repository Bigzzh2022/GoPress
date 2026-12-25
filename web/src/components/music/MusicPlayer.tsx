import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSiteConfig } from '../../config/site-context';
import { FfIcon } from '../firefly/Icon';

export interface Track {
  name: string;
  artist: string;
  url: string;
  cover: string;
  lrc: string;
}

interface LyricLine {
  time: number;
  text: string;
}

interface MusicContextValue {
  tracks: Track[];
  loading: boolean;
  error: string;
  index: number;
  current: Track | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playMode: 'list' | 'one' | 'random';
  lyrics: LyricLine[];
  activeLyric: number;
  lyricsLoading: boolean;
  playAt: (i: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  cycleMode: () => void;
  retry: () => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

function parseLrc(raw: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const matches = [...line.matchAll(/\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    if (!matches.length || !text) continue;
    for (const m of matches) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const frac = m[3] ? Number(m[3].padEnd(3, '0').slice(0, 3)) / 1000 : 0;
      out.push({ time: min * 60 + sec + frac, text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildMetingUrl(template: string, server: string, type: string, id: string, auth: string): string {
  const r = String(Math.floor(Math.random() * 1e8));
  return template
    .replace(/:server/g, encodeURIComponent(server))
    .replace(/:type/g, encodeURIComponent(type))
    .replace(/:id/g, encodeURIComponent(id))
    .replace(/:r/g, r)
    .replace(/:auth/g, encodeURIComponent(auth));
}

async function fetchTracksFromMeting(cfg: MusicModuleShape): Promise<Track[]> {
  const templates = [cfg.meting.api, ...cfg.meting.fallbackApis].map((t) => (t || '').trim()).filter(Boolean);
  let lastErr: unknown = null;
  for (const tpl of templates) {
    try {
      const url = buildMetingUrl(tpl, cfg.meting.server, cfg.meting.type, cfg.meting.id, cfg.meting.auth);
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);
      const resp = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!resp.ok) throw new Error(`Meting API HTTP ${resp.status}`);
      const json = await resp.json();
      const list = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
      const tracks: Track[] = list.map((item: Record<string, unknown>) => ({
        name: String(item.name ?? item.title ?? '未知歌曲'),
        artist: String(item.artist ?? item.author ?? '未知艺术家'),
        url: String(item.url ?? ''),
        cover: String(item.pic ?? item.cover ?? ''),
        lrc: String(item.lrc ?? ''),
      })).filter((t: Track) => t.url);
      if (tracks.length) return tracks;
      lastErr = new Error('接口返回的歌单为空');
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('无法从 Meting API 获取歌单');
}

type MusicModuleShape = ReturnType<typeof useSiteConfig>['theme']['music'];

export function MusicPlayerProvider({ children }: { children: ReactNode }) {
  const { theme } = useSiteConfig();
  const music = theme.music;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(music.volume);
  const [playMode, setPlayMode] = useState<'list' | 'one' | 'random'>(music.playMode);
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);

  useEffect(() => { setVolumeState(music.volume); }, [music.volume]);
  useEffect(() => { setPlayMode(music.playMode); }, [music.playMode]);

  useEffect(() => {
    let cancelled = false;
    setError('');
    if (music.mode === 'local') {
      const list = music.local.playlist.filter((t) => t.url).map((t) => ({ ...t }));
      setTracks(list);
      setIndex(0);
      return () => { cancelled = true; };
    }
    if (!music.meting.id.trim()) {
      setTracks([]);
      setLoading(false);
      return () => { cancelled = true; };
    }
    setLoading(true);
    fetchTracksFromMeting(music)
      .then((list) => {
        if (cancelled) return;
        setTracks(list);
        setIndex(0);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setTracks([]);
        setLoading(false);
        setError(err instanceof Error ? err.message : '歌单加载失败');
      });
    return () => { cancelled = true; };
  }, [music.mode, music.meting.api, music.meting.server, music.meting.type, music.meting.id, music.meting.auth, music.meting.fallbackApis.join('|'), music.local.playlist, attempt]);

  const current = tracks[index] ?? null;

  // 当前曲目切换时加载音频。
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    audio.src = current.url;
    audio.volume = volume;
    audio.load();
    if (playing) {
      audio.play().catch(() => setPlaying(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.url]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // 歌词拉取与解析（支持 URL 与内嵌 LRC 字符串）。
  useEffect(() => {
    let cancelled = false;
    setLyrics([]);
    if (!music.showLyrics || !current?.lrc) return undefined;
    const lrc = current.lrc.trim();
    if (!lrc.startsWith('/') && !/^https?:\/\//i.test(lrc)) {
      setLyrics(parseLrc(lrc));
      return undefined;
    }
    setLyricsLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    fetch(lrc, { signal: controller.signal })
      .then((r) => (r.ok ? r.text() : ''))
      .then((text) => {
        if (cancelled) return;
        let raw = text;
        if (raw.trim().startsWith('{')) {
          try { raw = String(JSON.parse(raw)?.lyric ?? raw); } catch { /* 原样按 LRC 解析 */ }
        }
        setLyrics(parseLrc(raw));
      })
      .catch(() => { if (!cancelled) setLyrics([]); })
      .finally(() => { window.clearTimeout(timer); if (!cancelled) setLyricsLoading(false); });
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [current?.lrc, music.showLyrics]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => setPlaying(false));
    }
  };

  const playAt = (i: number) => {
    if (!tracks.length) return;
    const nextIdx = ((i % tracks.length) + tracks.length) % tracks.length;
    setIndex(nextIdx);
    setPlaying(true);
  };

  const next = () => {
    if (!tracks.length) return;
    if (playMode === 'random' && tracks.length > 1) {
      let r = Math.floor(Math.random() * tracks.length);
      if (r === index) r = (r + 1) % tracks.length;
      playAt(r);
      return;
    }
    playAt((index + 1) % tracks.length);
  };

  const prev = () => {
    if (!tracks.length) return;
    playAt((index - 1 + tracks.length) % tracks.length);
  };

  const seek = (seconds: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = seconds;
      setCurrentTime(seconds);
    }
  };

  const cycleMode = () => {
    setPlayMode((m) => (m === 'list' ? 'one' : m === 'one' ? 'random' : 'list'));
  };

  const activeLyric = useMemo(() => {
    let found = -1;
    for (let i = 0; i < lyrics.length; i += 1) {
      if (lyrics[i].time <= currentTime + 0.2) found = i;
      else break;
    }
    return found;
  }, [lyrics, currentTime]);

  const value: MusicContextValue = {
    tracks, loading, error, index, current, playing, currentTime, duration, volume, playMode,
    lyrics, activeLyric, lyricsLoading, playAt, toggle, next, prev, seek,
    setVolume: setVolumeState, cycleMode, retry: () => setAttempt((a) => a + 1),
  };

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* 统一的隐藏 audio 元素；only 在有曲目且触发播放时才发声 */}
      <audio
        ref={audioRef}
        preload="none"
        loop={playMode === 'one'}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => { if (playMode !== 'one') next(); }}
        onError={() => { if (current) setError('音频加载失败，可点击下一首切换其他歌曲。'); }}
      />
    </MusicContext.Provider>
  );
}

function useMusic() {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('MusicPlayer components must be used inside MusicPlayerProvider');
  return ctx;
}

const modeLabels: Record<'list' | 'one' | 'random', string> = {
  list: '列表循环', one: '单曲循环', random: '随机播放',
};

export function MusicPlayerCard({ compact = false }: { compact?: boolean }) {
  const {
    tracks, loading, error, index, current, playing, currentTime, duration, volume, playMode,
    lyrics, activeLyric, lyricsLoading, playAt, toggle, next, prev, seek, setVolume, cycleMode, retry,
  } = useMusic();
  const { theme } = useSiteConfig();
  const activeLyricRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeLyricRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeLyric]);

  if (loading) return <div className="ff-music-card"><p className="ff-toc-empty">正在拉取歌单…</p></div>;
  if (error) {
    return (
      <div className="ff-music-card">
        <p className="ff-music-error" role="alert">{error}</p>
        <div className="ff-music-actions">
          <button type="button" className="ff-btn-regular is-small" onClick={retry}>重试</button>
          {tracks.length > 0 && <button type="button" className="ff-btn-regular is-small" onClick={next}>下一首</button>}
        </div>
      </div>
    );
  }
  if (!current) {
    return (
      <div className="ff-music-card">
        <p className="ff-toc-empty">音乐播放器尚未配置歌曲。请在站点设置 → 功能配置 → 音乐播放器中填写 Meting 歌单 ID 或本地歌曲列表。</p>
      </div>
    );
  }

  return (
    <div className={`ff-music-card${compact ? ' is-compact' : ''}`}>
      <div className="ff-music-head">
        <div className={`ff-music-cover${playing ? ' is-spinning' : ''}`}>
          {current.cover ? <img src={current.cover} alt="" referrerPolicy="no-referrer" /> : <FfIcon name="music" size={24} />}
        </div>
        <div className="ff-music-info">
          <strong title={current.name}>{current.name}</strong>
          <span title={current.artist}>{current.artist}</span>
        </div>
      </div>
      <div className="ff-music-progress">
        <input
          type="range" aria-label="播放进度" min={0} max={duration || 0} step={0.5}
          value={Math.min(currentTime, duration || currentTime)} onChange={(e) => seek(Number(e.target.value))}
        />
        <div className="ff-music-time"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>
      </div>
      <div className="ff-music-controls">
        <button type="button" className="ff-icon-btn" aria-label="播放模式：点击切换" title={modeLabels[playMode]} onClick={cycleMode}>
          <span className="ff-music-mode-text">{playMode === 'list' ? '循环' : playMode === 'one' ? '单曲' : '随机'}</span>
        </button>
        <button type="button" className="ff-icon-btn" aria-label="上一首" onClick={prev}><FfIcon name="prev" size={18} /></button>
        <button type="button" className="ff-music-play-btn" aria-label={playing ? '暂停' : '播放'} onClick={toggle}>
          <FfIcon name={playing ? 'pause' : 'play'} size={20} />
        </button>
        <button type="button" className="ff-icon-btn" aria-label="下一首" onClick={next}><FfIcon name="next" size={18} /></button>
        <span className="ff-music-vol" title="音量">
          <FfIcon name="volume" size={14} />
          <input type="range" aria-label="音量" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
        </span>
      </div>
      {theme.music.showLyrics && (
        <div className="ff-music-lyrics" aria-label="歌词">
          {lyricsLoading && <p className="ff-toc-empty">歌词加载中…</p>}
          {!lyricsLoading && !lyrics.length && <p className="ff-toc-empty">暂无歌词</p>}
          {lyrics.map((line, i) => (
            <div
              key={`${line.time}-${i}`}
              ref={i === activeLyric ? activeLyricRef : undefined}
              className={`ff-lyric-line${i === activeLyric ? ' is-active' : ''}`}
              onClick={() => seek(line.time)}
            >
              {line.text}
            </div>
          ))}
        </div>
      )}
      {!compact && tracks.length > 1 && (
        <div className="ff-music-list">
          {tracks.slice(0, 30).map((t, i) => (
            <button type="button" key={`${t.url}-${i}`} className={`ff-music-list-item${i === index ? ' is-active' : ''}`} onClick={() => playAt(i)}>
              <span>{i + 1}. {t.name}</span>
              <small>{t.artist}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** 导航栏音乐入口按钮 + 浮层播放器。 */
export function NavbarMusicControl() {
  const { theme } = useSiteConfig();
  const [open, setOpen] = useState(false);
  const { playing } = useMusic();
  if (!theme.music.showInNavbar) return null;
  return (
    <div className="ff-nav-popover-wrap">
      <button
        type="button"
        className={`ff-icon-btn${open ? ' is-active' : ''}`}
        aria-label={playing ? '音乐播放器（播放中）' : '打开音乐播放器'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <FfIcon name="music" size={19} className={playing ? 'ff-spin-slow' : undefined} />
      </button>
      {open && (
        <div className="ff-nav-popover ff-music-popover" role="dialog" aria-label="音乐播放器">
          <MusicPlayerCard compact />
        </div>
      )}
    </div>
  );
}
