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

const MARKS = ['Aa','A!','◉','≋','✧','☺','A_','⇣','✴','Z̸','◌','▣','◒','☼','Aa','“”','◭','◩','☰','▥','—'];
const TONES = ['#8057bd','#bb4141','#287775','#157b97','#437caa','#b35e8c','#9e8159','#a76927','#3f46ae','#a92468','#177dd4','#6445a4','#986544','#ad3875','#af6e50','#5357bb','#734abd','#be795e','#296e71','#347983','#555761'];

const FILTERS = [['All', 'Mind'], ['Subtle', 'Finom'], ['Motion', 'Mozgás'], ['Glow', 'Fények'], ['Favorites', 'Kedvencek']];

function App({ initial }: { initial: GlowState }) {
  const [state, setState] = useState(initial);
  const [query, setQuery] = useState('');
  const [starred, setStarred] = useState(false);
  const [albumPreview, setAlbumPreview] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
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
  const sample = { ...state, lines: demo(s.english), position: 0, screenPosition: 0, playbackRate: 1, correction: 0, updatedAt: sampleStart, playing: true };
  const ids = useMemo(() => CORE.gallery(filter, s.favorites).filter(i =>
    !query || CORE.styleMatches(query, [DATA.STYLES[i], word(true, DATA.STYLES[i]), DATA.KINDS[i], word(true, DATA.KINDS[i]), String(i + 1).padStart(2,'0')])
  ), [query, filter, s.favorites]);
  const screens = useMemo(() => BIG.NAMES.map((_, i) => i).filter(i =>
    (!starred || (s.bigFavorites & (1 << i))) && (!query || CORE.styleMatches(query, [...BIG.NAMES[i], String(i + 1).padStart(2,'0')]))
  ), [query, starred, s.bigFavorites]);
  const favoriteBig = Boolean(s.bigFavorites & (1 << s.bigStyle));
  const result = s.big ? screens : ids;
  const live = state.lines.length > 0;
  const albumAvailable = !live && s.big && s.coverOnly && !state.captionOnly && Boolean(state.song.title);
  const showingAlbum = albumAvailable && albumPreview;
  const syncLabel = !live ? (state.kind === 'loading' ? t('Finding lyrics…','Dalszöveg keresése…') :
    state.kind === 'error' ? t('Lyrics unavailable · Demo','Letöltési hiba · Minta') :
    state.kind === 'none' ? t('No timed lyrics · Demo','Nincs időzített szöveg · Minta') :
    t('Demo','Minta')) : state.lines.some(l => l.onsets?.length) ? t('Word timing','Szóidőzítés') : t('Line timing','Soridőzítés');
  const loadLyrics = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.lrc') || file.size > 2_000_000) { setHint(false); return; }
    const song = latest.current.song;
    const trackKey = JSON.stringify([song.title, song.artist, song.album, song.apple]);
    try { setHint(await glow.lrc(await file.text(), trackKey)); } catch { setHint(false); }
  };
  useEffect(() => { setQuery(''); setAlbumPreview(false); }, [s.big]);
  useEffect(() => { if (!albumAvailable) setAlbumPreview(false); }, [albumAvailable]);
  useEffect(() => { setHint(null); }, [state.track]);
  useEffect(() => {
    if (hint === null) return;
    const id = window.setTimeout(() => setHint(null), 4200);
    return () => clearTimeout(id);
  }, [hint]);
  useEffect(() => { document.documentElement.lang = s.english ? 'en' : 'hu'; }, [s.english]);

  const set = useCallback((patch: Partial<Settings>) => {
    // Show the change at once; the main process confirms it with the next state.
    setState((old) => ({ ...old, settings: { ...old.settings, ...patch } }));
    glow.change(patch);
  }, []);
  const toggleFavorite = (id: number) => set({ favorites: s.favorites ^ (1n << BigInt(id)) });
  const step = (dir: 1 | -1) => {
    if (!result.length) return;
    const at = result.indexOf(s.big ? s.bigStyle : s.style);
    const id = result[at < 0 ? (dir > 0 ? 0 : result.length - 1) : (at + dir + result.length) % result.length];
    set(s.big ? { bigStyle: id } : { style: id });
  };
  const starBig = () => set({ bigFavorites: s.bigFavorites ^ (1 << s.bigStyle) });

  useEffect(() => { glow.onState(setState); }, []);
  useEffect(() => { glow.onMaximized(setMaximized); }, []);
  useEffect(() => { document.getElementById('root')!.classList.toggle('maximized', maximized); }, [maximized]);
  useEffect(() => {
    if (s.big) return;
    const scene = new SCENE.Scene();
    const canvas = preview.current!;
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(canvas);
    const stop = animate(at => {
      if (visible && !document.hidden) drawPreview(canvas, scene, latest.current, at);
    });
    return () => { observer.disconnect(); stop(); };
  }, [s.big]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault(); search.current?.focus(); search.current?.select(); return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'Escape' && query) { setQuery(''); search.current?.blur(); return; }
      if ((e.target as Element).matches('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key.toLowerCase() === 'f' && !e.repeat) s.big ? starBig() : toggleFavorite(s.style);
      else if (e.key.toLowerCase() === 'm') set({ style: 36, big: false });
      else if (e.key === 'Home') document.getElementById('left')!.scrollTop = 0;
    };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = async (e: DragEvent) => {
      e.preventDefault();
      await loadLyrics(e.dataTransfer?.files[0]);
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
        <span id="hint" role="status">
          {hint === null ? t('Drop a timed .lrc file onto this window', 'Időzített .lrc fájlt ide húzhatsz')
            : hint ? t('Local .lrc loaded', 'Helyi .lrc betöltve')
              : t('Play a track and drop a valid UTF-8 .lrc file', 'Indíts el egy dalt, majd húzz ide egy UTF-8 .lrc fájlt')}
        </span>
        <input hidden ref={picker} type="file" accept=".lrc" onChange={e => {
          void loadLyrics(e.target.files?.[0]); e.target.value = '';
        }} />
        <button id="open-lrc" onClick={() => picker.current?.click()}>{t('Open .lrc','LRC megnyitása')}</button>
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
          <div className="preview-head">
            <strong>{s.big ? t('Big screen','Nagy képernyő') : t('Windowed','Ablakos')} <span> / </span>
              {s.big ? BIG.NAMES[s.bigStyle][s.english ? 0 : 1] : word(s.english, DATA.STYLES[s.style])}</strong>
            <small data-live={live}>{showingAlbum ? t('Album view','Album nézet') : syncLabel}</small>
            {!live && (state.kind === 'none' || state.kind === 'error') &&
              <button id="retry-lyrics" className="album-toggle" onClick={() => {
                const { title, artist, album, apple } = state.song;
                glow.retryLyrics(JSON.stringify([title, artist, album, apple]));
              }}>{t('Try again','Újrapróbálás')}</button>}
            {albumAvailable && <button id="album-preview-toggle" className="album-toggle" aria-pressed={showingAlbum}
              onClick={() => setAlbumPreview(!albumPreview)}>{showingAlbum ? t('Style preview','Stílus előnézete') : t('Album preview','Album előnézete')}</button>}
            <button onClick={() => glow.toggleHidden()} aria-pressed={!state.hidden}>
              {state.hidden ? t('Show lyrics','Felirat bekapcsolása') : t('Hide lyrics','Felirat elrejtése')}
            </button>
          </div>
          <div id="hero" className={s.big ? "wide" : ""}>
            <canvas ref={preview} id="preview" />
            {s.big && <BigView state={live || showingAlbum ? state : sample} demo={!live && !showingAlbum} />}
            <button className="step" id="prev" disabled={!result.length} aria-label={t('Previous style','Előző stílus')} onClick={() => step(-1)}>‹</button>
            <button className="step" id="next" disabled={!result.length} aria-label={t('Next style','Következő stílus')} onClick={() => step(1)}>›</button>
            {!s.big && <AnimatePresence mode="wait">
              <motion.div id="caption" key={s.style} initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }}>
                <b>{word(s.english, DATA.STYLES[s.style])}</b> <span>{word(s.english, DATA.NOTES[s.style])}</span>
              </motion.div>
            </AnimatePresence>}
          </div>
          <Player state={state} />
          <div className="library-head">
            <strong>{t('Styles','Stílusok')} <small>{result.length}</small></strong>
            {s.big && <button className="fav-filter" aria-pressed={starred} onClick={() => setStarred(!starred)}>★ {t('Favorites','Kedvencek')}</button>}
            <input ref={search} id="style-search" type="search" value={query} onChange={e => setQuery(e.target.value)}
              placeholder={t('Find a style  ·  Ctrl K','Stíluskeresés  ·  Ctrl K')} aria-label={t('Find a style','Stíluskeresés')} />
          </div>
          {s.big ? <>
            <div className="big-nav"><button onClick={starBig} aria-pressed={favoriteBig} title={t('Favorite · F','Kedvenc · F')}
              aria-label={t('Favorite this style','Stílus megjelölése kedvencként')}>{favoriteBig ? '★' : '☆'}</button><strong>{t('Big screen', 'Nagy képernyő')} · {BIG.NAMES[s.bigStyle][s.english ? 0 : 1]}</strong>
              <small>{String(s.bigStyle + 1).padStart(2, '0')} / {BIG.NAMES.length}　← →</small>
            </div>
            <div className="screen-choices">
              {screens.map(n => <button key={n} aria-pressed={s.bigStyle === n}
                style={{ '--tone': TONES[n] } as React.CSSProperties}
                onClick={() => { set({ bigStyle: n }); document.getElementById('left')?.scrollTo({ top: 0, behavior: s.eco ? 'auto' : 'smooth' }); }}>
                <small>{String(n + 1).padStart(2, '0')}</small><i aria-hidden>{MARKS[n]}</i><b>{s.bigFavorites & (1 << n) ? '★ ' : ''}{t(...BIG.NAMES[n])}</b>
              </button>)}
            </div>
          </> : <>
          <nav id="filters">
            {FILTERS.map(([en, hu], i) => (
              <button key={en} aria-pressed={filter === i} className={filter === i ? 'active' : ''} onClick={() => setFilter(i)}>
                {filter === i && <motion.i layoutId="pill" />}
                <span>{t(en, hu)}</span>
              </button>
            ))}
          </nav>
          <Gallery ids={ids} settings={s} onSelect={(style) => set({ style })} onFavorite={toggleFavorite} />
          </>}
          {!result.length && <div className="empty-library">
            <p>{query ? t('No matching styles','Nincs találat') : t('Use the star to save styles here.','A csillaggal menthetsz ide stílusokat.')}</p>
            <button onClick={() => { setQuery(''); setStarred(false); setFilter(0); }}>{t('Show all styles','Összes stílus')}</button>
          </div>}
        </motion.section>
        <Panel settings={s} hidden={state.hidden} displays={state.displays ?? []} set={set} />
      </main>
    </MotionConfig>
  );
}

// Word bitmaps must be built with the real fonts.
Promise.allSettled([...document.fonts].map((f) => f.load())).then(async () => {
  createRoot(document.getElementById('root')!).render(<App initial={await glow.state()} />);
});
