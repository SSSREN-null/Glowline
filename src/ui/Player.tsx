import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { animate, position } from './draw';
import { tr } from './text';

function Cover({ pixels, round }: { pixels: string | null; round: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    const side = pixels ? Math.round(Math.sqrt(atob(pixels).length / 4)) : 96;
    ref.current!.width = ref.current!.height = side;
    if (pixels) {
      const bgra = Uint8Array.from(atob(pixels), (ch) => ch.charCodeAt(0));
      const image = c.createImageData(side, side);
      for (let i = 0; i < bgra.length; i += 4) image.data.set([bgra[i + 2], bgra[i + 1], bgra[i], 255], i);
      c.putImageData(image, 0, 0);
      return;
    }
    for (const [r, color] of [[48, '#15162a'], [40, '#0b1020'], [15, '#47e58b'], [6, '#101322']] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(48, 48, r, 0, Math.PI * 2);
      c.fill();
    }
  }, [pixels]);
  return <canvas ref={ref} id="cover" className={round ? '' : 'portrait'} width={96} height={96} onClick={() => glow.profile()} />;
}

export function Player({ state }: { state: GlowState }) {
  const { song, playing, captionOnly, local } = state;
  const english = state.settings.english;
  const t = (en: string, hu: string) => tr(english, en, hu);
  const active = Boolean(song.title);
  const status = !active ? t('WAITING', 'VÁRAKOZÁS') : captionOnly ? t('WINDOW TITLE', 'ABLAKCÍM')
    : playing ? t('NOW PLAYING', 'LEJÁTSZÁS') : t('PAUSED', 'SZÜNET');
  const progress = useRef<HTMLProgressElement>(null);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => animate(() => {
    const s = latest.current;
    if (progress.current) progress.current.value = s.duration > 0 ? Math.min(1, position(s) / s.duration) : 0;
  }), []);

  return (
    <div id="player">
      <Cover pixels={song.cover ?? song.portrait?.pixels ?? null} round={Boolean(song.cover) || !song.portrait} />
      <div id="meta">
        <div id="source">{`${song.apple ? 'APPLE MUSIC' : 'SPOTIFY'}   /   ${status}${local ? '   /   .lrc' : ''}`}</div>
        <AnimatePresence mode="wait">
          <motion.div key={song.title} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}>
            <div id="title">{active ? song.title : t('Play a track', 'Indíts el egy dalt')}</div>
            <div id="artist">{active ? song.artist || song.album : t('Spotify or Apple Music', 'Spotify vagy Apple Music')}</div>
          </motion.div>
        </AnimatePresence>
        <progress ref={progress} id="time" max={1} />
      </div>
      <div id="keys">
        {([[177, '⏮', 'Previous track'], [179, '⏯', 'Play or pause'], [176, '⏭', 'Next track']] as const).map(([key, icon, label]) => (
          <motion.button key={key} aria-label={label} whileTap={{ scale: 0.85 }} onClick={() => glow.media(key)}>{icon}</motion.button>
        ))}
      </div>
    </div>
  );
}
