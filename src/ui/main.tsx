// The settings window: live preview, player card, style gallery and every option.
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BigView } from './BigView';
import { animate, demo, drawPreview } from './draw';
import { Gallery } from './Gallery';
import { Panel } from './Panel';
import { Player } from './Player';
import { tr, word } from './text';

const FILTERS = [['All', 'Mind'], ['Subtle', 'Finom'], ['Motion', 'Mozgás'], ['Glow', 'Fények'], ['Favorites', 'Kedvencek']];

function App({ initial }: { initial: GlowState }) {
  const [state, setState] = useState(initial);
  const [filter, setFilter] = useState(0);
  const [hint, setHint] = useState<boolean | null>(null);
  const [maximized, setMaximized] = useState(false);
  const latest = useRef(state);
  latest.current = state;
  const preview = useRef<HTMLCanvasElement>(null);
  const s = state.settings;
  const t = (en: string, hu: string) => tr(s.english, en, hu);
  // Without a song the big screen preview shows sample lines.
  const sampleStart = useMemo(() => Date.now(), [s.big, s.bigStyle, s.english, !!state.lines.length]);
  const sample = { ...state, lines: demo(s.english), position: 0, correction: 0, updatedAt: sampleStart, playing: true };
  const ids = CORE.gallery(filter, s.favorites);

  const set = useCallback((patch: Partial<Settings>) => {
    // Show the change at once; the main process confirms it with the next state.
    setState((old) => ({ ...old, settings: { ...old.settings, ...patch } }));
    glow.change(patch);
  }, []);
  const toggleFavorite = (id: number) => set({ favorites: s.favorites ^ (1n << BigInt(id)) });
  const step = (dir: 1 | -1) => {
    if (!ids.length) return;
    const at = ids.indexOf(s.style);
    set({ style: ids[at < 0 ? (dir > 0 ? 0 : ids.length - 1) : (at + dir + ids.length) % ids.length] });
  };

  useEffect(() => { glow.onState(setState); }, []);
  useEffect(() => { glow.onMaximized(setMaximized); }, []);
  useEffect(() => { document.getElementById('root')!.classList.toggle('maximized', maximized); }, [maximized]);
  useEffect(() => {
    const scene = new SCENE.Scene();
    return animate((at) => drawPreview(preview.current!, scene, latest.current, at));
  }, []);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as Element).matches('input, select')) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key.toLowerCase() === 'f') toggleFavorite(s.style);
      else if (e.key.toLowerCase() === 'm') set({ style: 36 });
      else if (e.key === 'Home') document.getElementById('left')!.scrollTop = 0;
    };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = async (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (!file || !file.name.toLowerCase().endsWith('.lrc') || file.size > 2_000_000) return;
      setHint(await glow.lrc(await file.text()));
    };
    addEventListener('keydown', keys);
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('keydown', keys);
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
    };
  });

  return (
    <MotionConfig reducedMotion="user">
      <header>
        <h1>Glowline <small>v26</small></h1>
        <span id="hint">
          {hint === null ? t('Drop a timed .lrc file onto this window', 'Időzített .lrc fájlt ide húzhatsz')
            : hint ? t('Local .lrc loaded', 'Helyi .lrc betöltve')
              : t('Play a track and drop a valid UTF-8 .lrc file', 'Indíts el egy dalt, majd húzz ide egy UTF-8 .lrc fájlt')}
        </span>
        <button onClick={() => set({ english: !s.english })}>{s.english ? 'HU' : 'EN'}</button>
        <motion.button className="primary" whileHover={{ scale: 1.05 }} onClick={() => glow.hideMenu()}>{t('✓ Done', '✓ Kész')}</motion.button>
        <div id="window">
          <button aria-label={t('Minimize', 'Kis méret')} onClick={() => glow.minimize()}>—</button>
          <button aria-label={t('Maximize', 'Teljes méret')} onClick={() => glow.maximize()}>{maximized ? '❐' : '☐'}</button>
          <button aria-label={t('Close', 'Bezárás')} id="close" onClick={() => glow.hideMenu()}>✕</button>
        </div>
      </header>
      <main>
        <motion.section id="left" layoutScroll>
          <div id="hero">
            <canvas ref={preview} id="preview" />
            {s.big && <BigView state={state.lines.length ? state : sample} demo={!state.lines.length} />}
            <button className="step" id="prev" aria-label="Previous" onClick={() => step(-1)}>‹</button>
            <button className="step" id="next" aria-label="Next" onClick={() => step(1)}>›</button>
            <AnimatePresence mode="wait">
              <motion.div id="caption" key={s.style} initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }}>
                <b>{word(s.english, DATA.STYLES[s.style])}</b> <span>{word(s.english, DATA.NOTES[s.style])}</span>
              </motion.div>
            </AnimatePresence>
          </div>
          <Player state={state} />
          <nav id="filters">
            {FILTERS.map(([en, hu], i) => (
              <button key={en} className={filter === i ? 'active' : ''} onClick={() => setFilter(i)}>
                {filter === i && <motion.i layoutId="pill" />}
                <span>{t(en, hu)}</span>
              </button>
            ))}
          </nav>
          <Gallery ids={ids} settings={s} onSelect={(style) => set({ style })} onFavorite={toggleFavorite} />
        </motion.section>
        <Panel settings={s} hidden={state.hidden} set={set} />
      </main>
    </MotionConfig>
  );
}

// Word bitmaps must be built with the real fonts.
Promise.allSettled([...document.fonts].map((f) => f.load())).then(async () => {
  createRoot(document.getElementById('root')!).render(<App initial={await glow.state()} />);
});
