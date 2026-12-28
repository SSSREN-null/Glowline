import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { animate } from './draw';
import { tr } from './text';

function decode(pixels: string | null) {
  const size = CORE.artSide(pixels);
  if (!pixels || !size) return null;
  const raw = atob(pixels);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  let r = 0, g = 0, b = 0, weight = 0;
  for (let i = 0; i < raw.length; i += 4) {
    const red = raw.charCodeAt(i + 2), green = raw.charCodeAt(i + 1), blue = raw.charCodeAt(i);
    image.data[i] = red;
    image.data[i + 1] = green;
    image.data[i + 2] = blue;
    image.data[i + 3] = 255;
    if (i % 16) continue;
    const w = 1 + Math.max(red, green, blue) - Math.min(red, green, blue);
    r += red * w; g += green * w; b += blue * w; weight += w;
  }
  ctx.putImageData(image, 0, 0);
  return { url: canvas.toDataURL(), tint: 'rgb(' + [r,g,b].map(v => Math.round(v / weight)).join() + ')' };
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

export function Player({ state }: { state: GlowState }) {
  const { song, playing, captionOnly, local } = state;
  const english = state.settings.english;
  const t = (en: string, hu: string) => tr(english, en, hu);
  const active = Boolean(song.title);
  const status = !active ? t('WAITING', 'VÁRAKOZÁS') : captionOnly ? t('WINDOW TITLE', 'ABLAKCÍM')
    : playing ? t('NOW PLAYING', 'LEJÁTSZÁS') : t('PAUSED', 'SZÜNET');
  const track = JSON.stringify([song.title, song.artist, song.album, song.apple]);
  const pixels = song.cover || song.portrait?.pixels || null;
  const art = useMemo(() => decode(pixels), [pixels]);
  const [large, setLarge] = useState<{ key: number; url: string } | null>(null);
  useEffect(() => {
    const key = song.artKey;
    setLarge(null);
    if (!key) return;
    let live = true;
    void glow.menuArt(key).then(async url => {
      if (!live || !url) return;
      const image = new Image();
      image.src = url;
      await image.decode();
      if (live) setLarge({ key, url });
    }).catch(() => {}); // Keep the already visible session thumbnail.
    return () => { live = false; };
  }, [song.artKey]);
  const src = large && large.key === song.artKey ? large.url : art?.url;
  const progress = useRef<HTMLDivElement>(null);
  const elapsed = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const paint = () => {
      const dt = playing ? Math.max(0, Date.now() - state.updatedAt) : 0;
      const now = Math.max(0, Math.min(state.duration, state.position + dt + state.correction * Math.min(dt / 1000, 1)));
      if (progress.current) progress.current.style.transform = 'scaleX(' + (state.duration ? now / state.duration : 0) + ')';
      if (elapsed.current && elapsed.current.textContent !== clock(now)) elapsed.current.textContent = clock(now);
    };
    paint();
    if (playing && state.duration > 0) return animate(paint);
  }, [state, playing]);

  return (
    <div id="player" data-playing={active && playing} data-eco={state.settings.eco}
      style={{ '--art-tint': art?.tint ?? '#6846bc', '--signal': song.apple ? '#ff879f' : '#62eba1' } as CSSProperties}>
      <button className="jacket" disabled={!song.portrait?.id} onClick={() => glow.profile()}
        aria-label={song.portrait?.id ? t('Open artist on Spotify', 'Előadó megnyitása a Spotifyon') : t('Album cover', 'Albumborító')}>
        <i className="vinyl" aria-hidden="true" />
        <span className="sleeve-art">
          <AnimatePresence initial={false}>
            {src ? <motion.img key={track + (song.cover ? 'cover' : 'artist')} id="cover" alt="" draggable={false} src={src}
              initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: .32, ease: [.22, 1, .36, 1] }} /> :
              <motion.span key="empty" className="empty-art" exit={{ opacity: 0 }}>♪</motion.span>}
          </AnimatePresence>
        </span>
      </button>
      <div id="meta">
        <div id="source"><span className="sound-bars" aria-hidden="true"><i/><i/><i/><i/></span>
          {`${song.apple ? 'APPLE MUSIC' : 'SPOTIFY'}   /   ${status}${local ? '   /   .lrc' : ''}`}</div>
        <motion.div key={track} initial={{ y: 7, opacity: .35 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .24 }}>
          <div id="title" title={song.title}>{active ? song.title : t('Play a track', 'Indíts el egy dalt')}</div>
          <div id="artist" title={song.artist}>{active ? song.artist || song.album : t('Spotify or Apple Music', 'Spotify vagy Apple Music')}</div>
        </motion.div>
        <div className="player-clock">
          <span ref={elapsed} />
          <div id="time"><div ref={progress} /></div>
          <span>{state.duration ? clock(state.duration) : '–:––'}</span>
        </div>
      </div>
      <div id="keys">
        {([[177, 'M5 5h2v14H5z M19 5v14L8 12z', t('Previous track','Előző dal')],
          [179, playing ? 'M6 5h4v14H6z M14 5h4v14h-4z' : 'M7 4v16l13-8z', playing ? t('Pause','Szünet') : t('Play','Lejátszás')],
          [176, 'M17 5h2v14h-2z M5 5v14l11-7z', t('Next track','Következő dal')]] as const).map(([key, path, label]) => (
          <motion.button key={key} aria-label={label} title={label} whileTap={{ scale: .9 }} onClick={() => glow.media(key)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d={path}/></svg>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
