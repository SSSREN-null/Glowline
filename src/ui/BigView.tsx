// The big screen lyrics: React draws the words, Framer Motion moves them.
import { AnimatePresence, motion, useSpring, useTransform, type TargetAndTransition } from 'framer-motion';
import { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { useLyricFit } from './useLyricFit';
import { useAlbumImage } from './useAlbumImage';
import { Stage } from './Stage';
import { Chat } from './Chat';

interface Look { from: TargetAndTransition; to: (sung: boolean, on: boolean, k: number) => TargetAndTransition }
const pop = { type: 'spring', stiffness: 380, damping: 17, mass: 0.8 } as const;
const fade = (sung: boolean) => ({ opacity: sung ? 1 : 0.56, filter: sung ? 'blur(0px)' : 'blur(.018em)' });
const hidden = { opacity: 0, filter: 'blur(14px)' };

const LOOKS: Look[] = [
  { from: { ...hidden, y: 30 }, to: (sung, on) => ({ ...fade(sung), y: on ? '-.09em' : '0em', scale: on ? 1.08 : 1, color: on ? '#ffebbd' : '#ffffff' }) },
  { from: { ...hidden, scale: 1.65, rotate: -7, y: 28 }, to: () => ({ opacity: 1, filter: 'blur(0px)', scale: 1, rotate: 0, y: 0 }) },
  { from: { ...hidden, x: 90, rotateY: 60 }, to: (sung, on) => ({ ...fade(sung), x: 0, rotateY: 0, scale: on ? 1.12 : 1 }) },
  { from: { ...hidden, rotateX: -90 }, to: (sung, on) => ({ ...fade(sung), rotateX: 0, y: on ? -10 : 0 }) },
  { from: { ...hidden, y: 90 }, to: sung => sung
    ? { opacity: 1, filter: 'blur(0px)', y: 0 }
    : { opacity: 0.52, filter: 'blur(.018em)', y: 20 } },
  { from: { ...hidden, scale: 0.4 }, to: (sung, on) => ({ ...fade(sung), scale: on ? 1.12 : 1, y: on ? [0, -12, 0] : 0 }) },
  { from: {}, to: () => ({}) },
  { from: { opacity: 0, y: '-70cqh', rotate: -40 }, to: (sung) => (sung ? { opacity: 1, y: 0, rotate: 0, scaleY: [1, 1, 0.6, 1.15, 1] } : { opacity: 0, y: '-70cqh', rotate: -40 }) },
  { from: { ...hidden, scale: 0.32, rotate: 12 }, to: () => ({ opacity: 1, filter: 'blur(0px)', scale: 1, rotate: 0 }) },
  { from: { opacity: 0, x: -60, skewX: 45 }, to: (sung, on) => ({ opacity: sung ? 1 : 0.53, x: on ? [-30, 22, -12, 6, 0] : 0, skewX: on ? [35, -25, 12, 0] : 0 }) },
];
const ONE_WORD = [1, 8];
const clusters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// Keep future words in the layout. Only the current word needs glyph nodes.
// Very long tokens and quick cues appear in one step without a reveal queue.
function TypedWord({ text, visible, reveal }: { text: string; visible: boolean; reveal: boolean }) {
  if (!visible) return <b style={{ visibility: 'hidden' }}>{text}</b>;
  if (!reveal || text.length > 48) return <>{text}</>;
  const glyphs = Array.from(clusters.segment(text), item => item.segment);
  const step = Math.min(32, 125 / glyphs.length);
  return <>{glyphs.map((ch, i) => <b className="glyph" key={i} style={{ animationDelay: i * step + 'ms' }}>{ch}</b>)}</>;
}

// Each renderer installs one IPC listener. A stalled helper must not leave
// the cover zoomed or a peak stuck on the screen.
const sinks = new Set<(value: number | null) => void>();
let expiry = 0;
glow.onLevel(value => {
  if (!sinks.size) return;
  for (const sink of sinks) sink(value);
  clearTimeout(expiry);
  expiry = window.setTimeout(() => {
    for (const sink of sinks) sink(null);
  }, 450);
});

/** Re-renders only when the line or the sung word changes. */
function useWord(state: GlowState, demo: boolean) {
  const meter = useRef<HTMLDivElement>(null);
  const duration = demo ? state.lines.length * 2200 : state.duration;
  const shift = demo ? 0 : state.settings.shift;
  const end = duration > 0 ? duration - shift : 0;
  const origin = state.screenPosition ?? state.position;
  const speed = demo ? 1 : state.playbackRate ?? 1;
  const chat = state.settings.bigStyle === 10;
  const [at, setAt] = useState(() => CORE.screenCue(state.lines, demo ? 0 : origin - shift, end, chat, state.playing));
  useLayoutEffect(() => {
    let timer = 0;
    const tick = () => {
      const since = state.playing ? Math.max(0, Date.now() - state.updatedAt) : 0;
      const position = demo ? since % Math.max(1, duration)
        : CORE.playbackPosition(state, Date.now());
      if (meter.current) meter.current.style.transform = 'scaleX(' + (duration ? Math.min(1, position / duration) : 0) + ')';
      const next = CORE.screenCue(state.lines, position - shift, end, chat, state.playing);
      setAt(old => old.line === next.line && old.word === next.word && old.typing === next.typing && old.wordMs === next.wordMs ? old : next);
      if (!state.playing || (!demo && duration > 0 && position >= duration)) return;
      const cap = meter.current ? (state.settings.eco ? 120 : 70) : 500;
      // A negative clock correction slows the first second after a sample.
      // Wake on the corrected boundary, including across the end of the ramp.
      const ramp = demo ? 0 : Math.max(0, 1000 - since);
      const effective = speed + (demo ? 0 : state.correction / 1000);
      const until = next.delay <= ramp * effective ? next.delay / effective
        : ramp + (next.delay - ramp * effective) / speed;
      const wait = Math.min(cap, until);
      timer = window.setTimeout(tick, Math.max(4, Math.ceil(wait)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [state, demo, duration, shift, end, chat, origin, speed]);
  return { ...at, meter, end, pulseMs: Math.max(45, Math.round(at.wordMs / speed)) };
}

/** Cover pixels (base64 BGRA) as a picture and its three main colors. */
function useArt(state: GlowState) {
  const cover = state.song?.cover;
  const portrait = state.song?.portrait?.pixels ?? null;
  return useMemo(() => {
    const n = CORE.accent(state.settings) || 0xa855f7;
    const own = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const css = (c: number[]) => `rgb(${c.join()})`;
    // Cap the brightness of moving background layers only. Album art and
    // foreground accents keep their original colors.
    const light = ([r, g, b]: number[]) => (.2126 * r + .7152 * g + .0722 * b) / 255;
    const side = CORE.artSide(cover);
    const pixels = side ? cover : portrait;
    const size = side || CORE.artSide(portrait);
    if (!pixels || !size) return { url: '', light: light(own), colors: [css(own), '#3b4cca', '#c2367a'] };
    const bytes = atob(pixels);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(size, size);
    for (let i = 0; i < size * size * 4; i += 4) {
      const r = bytes.charCodeAt(i + 2), g = bytes.charCodeAt(i + 1), b = bytes.charCodeAt(i);
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    const found = CORE.albumPalette(image.data, size);
    return { url: canvas.toDataURL(), light: Math.max(...found.map(light)), colors: found.map(css) };
  }, [cover, cover ? null : portrait, state.settings.color, state.settings.custom]);
}

function LineBox({ text, settings, children }: { text: string; settings: Settings; children: React.ReactNode }) {
  const ref = useLyricFit(text, DATA.FONTS[settings.font], settings.size, settings.weight);
  return <div ref={ref} className="lineBox"><p className="line"
    style={{ fontWeight: settings.weight === 700 ? undefined : settings.weight }}>{children}</p></div>;
}

export function BigView({ state, demo = false }: { state: GlowState; demo?: boolean }) {
  const thumbnail = useArt(state);
  const url = useAlbumImage(state.song?.artKey, thumbnail.url);
  const art = url === thumbnail.url ? thumbnail : { ...thumbnail, url };
  // Retain the palette layer across track changes so the outgoing colors
  // can blend into the next sleeve, while all timed words reset immediately.
  return <div className="album-light" data-contrast={state.settings.background} data-blend={state.playing && !state.settings.eco}
    style={{ '--gl-primary': art.colors[0], '--gl-secondary': art.colors[1], '--gl-third': art.colors[2] } as React.CSSProperties}>
    {!demo && !state.lines.length ? <ArtworkScreen state={state} art={art} /> : <Screen art={art} key={JSON.stringify([state.song?.title, state.song?.artist, state.song?.album, state.song?.apple, state.settings.bigStyle, demo])} state={state} demo={demo} />}
  </div>;
}


function ArtworkScreen({ state, art }: { state: GlowState; art: ReturnType<typeof useArt> }) {
  const { meter } = useWord(state, false);
  const { song, settings: s } = state;
  const t = (en: string, hu: string) => s.english ? en : hu;
  const status = state.kind === 'loading' ? t('Finding timed lyrics…', 'Időzített dalszöveg keresése…') :
    state.kind === 'error' ? t('Lyrics unavailable', 'A dalszöveg nem érhető el') :
    t('No timed lyrics for this track', 'Ehhez a dalhoz nincs időzített szöveg');
  return <div className={'big artwork-only' + (s.eco ? ' eco' : '') + (!state.playing ? ' paused' : '')}
    style={{ opacity: s.opacity / 100 }}>
    <div className="artwork-wash" aria-hidden="true" />
    <motion.div className="artwork-grid" key={JSON.stringify([song.title, song.artist, song.album, song.apple])}
      initial={s.eco ? false : { opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: s.eco ? 0 : .38, ease: [.22, 1, .36, 1] }}>
      <div className="artwork-sleeve">
        <AnimatePresence initial={false}>
          {art.url ? <motion.img key={art.url.startsWith('data:image') ? song.artKey || 'thumb' : 'cover'} src={art.url} alt="" draggable={false}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: s.eco ? 0 : .3 }} />
            : <span aria-hidden="true">♪</span>}
        </AnimatePresence>
      </div>
      <div className="artwork-meta">
        <div className="artwork-service"><i />{song.apple ? 'Apple Music' : 'Spotify'} · {state.playing ? t('Now playing','Most szól') : t('Paused','Szünet')}</div>
        <h1>{song.title}</h1>
        <p>{song.artist || song.album}</p>
        {state.duration > 0 && <div className="artwork-rail"><div ref={meter} /></div>}
        <div className="artwork-status" role="status">{status}</div>
      </div>
    </motion.div>
  </div>;
}

function Screen({ state, demo, art }: { art: ReturnType<typeof useArt>; state: GlowState; demo: boolean }) {
  const s = state.settings;
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useLayoutEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const live = s.beat && state.playing && !reduced && !demo;
  const beat = useSpring(0, { stiffness: 500, damping: 36 });
  const bars = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = bars.current;
    const half = (row?.childElementCount ?? 0) / 2;
    const history = new Float32Array(half);
    let cursor = 0;
    const pulse = (value: number | null) => {
      if (value === null) {
        beat.jump(0);
        history.fill(0);
      } else {
        beat.set(value);
      }
      if (!row || !half) return;
      cursor = (cursor + half - 1) % half;
      history[cursor] = value ?? 0;
      for (let i = 0; i < half; i++) {
        const height = 0.06 + history[(cursor + i) % half] * (0.94 - 0.52 * i / half);
        const scale = 'scaleY(' + height.toFixed(3) + ')';
        (row.children[half - i - 1] as HTMLElement).style.transform = scale;
        (row.children[half + i] as HTMLElement).style.transform = scale;
      }
    };
    pulse(null);
    if (row) row.dataset.meter = live ? 'live' : 'idle';
    if (!live) return;
    sinks.add(pulse);
    return () => { sinks.delete(pulse); };
  }, [live, beat, s.eco]);
  const by = (max: number) => (x: number) => 1 + (s.beat && state.playing ? x * max : 0);
  const glowScale = useTransform(beat, by(0.18));
  const coverScale = useTransform(beat, by(0.075));
  const textScale = useTransform(beat, by(0.026));
  const kind = s.bigStyle;
  const { line, word, meter, typing, end, pulseMs } = useWord(state, demo);
  const index = kind >= 11 ? Math.max(0, line) : line;
  const text = state.lines[index]?.text?.trim() || '♪';
  const duration = CORE.cueEnd(state.lines, index, end)
    - (state.lines[index]?.ms ?? 0);
  const words = useMemo(() => text.split(/\s+/), [text]);
  const starts = useMemo(() => ONE_WORD.includes(kind) || kind === 10 || kind === 18
    ? [0] : CORE.phrasePages(words, duration), [words, duration, kind]);
  const page = Math.max(0, starts.findIndex((_, i) => (starts[i + 1] ?? Infinity) > word));
  const start = starts[page];
  const segment = words.slice(start, starts[page + 1]);
  const previous = page ? words.slice(starts[page - 1], start).join(' ') : state.lines[index - 1]?.text;
  const upcoming = page + 1 < starts.length ? words.slice(starts[page + 1], starts[page + 2]).join(' ') : state.lines[index + 1]?.text;
  const look = LOOKS[kind] ?? LOOKS[0];
  const shown = ONE_WORD.includes(kind) ? [words[word] ?? words[0]] : segment;
  const icons = kind === 5 ? segment.map(BIG.emojiFor) : [];
  const quick = pulseMs < 250 || CORE.fastCue(state.lines, line, true, end);
  const instant = starts.length > 1 || s.eco || quick || reduced || !state.playing;
  const mood = icons.filter((icon, k): icon is string => Boolean(icon) && start + k <= word);

  const shimmer = useTransform(beat, v => .36 + Math.min(1, Math.max(0, v)) * .42);
  const swell = useTransform(beat, v => 1 + .48 * Math.max(0, Math.min(1, v)));
  const scene = kind === 10 ? <motion.div className="chat-light" aria-hidden="true" style={{ scale: glowScale }}><i /><i /></motion.div> : !s.eco && !reduced && (
    <motion.div className="album-fx" aria-hidden="true" style={{ opacity: shimmer }}>
      <motion.div className="tide" style={{ scaleY: swell }}>
        <svg viewBox="0 0 1200 160" preserveAspectRatio="none">
          {Array.from({ length: 7 }, (_, j) => (
            <path key={j} d={`M0 85 C110 ${10+j*5} 175 ${150-j*12} 300 82 S475 ${18+j*10} 600 85 S800 ${150-j*11} 900 78 S1090 ${-12+j*10} 1200 85`}
              opacity={1 - j * .105} strokeWidth={j ? 1 : 2.4} />
          ))}
        </svg>
      </motion.div>
      {line >= 0 && !quick && state.playing && <div className="word-echo" key={line + ':' + word}>
        <i /><i /><i />
      </div>}
      <i className="ribbon" /><i className="ribbon twin" />
      {line >= 0 && !quick && state.playing && <i className="cue-flare" key={line} />}
    </motion.div>
  );
  if (kind >= 11) return <Stage pulseMs={pulseMs} scene={scene} reduced={reduced} end={end} segment={segment} start={start} previous={previous} upcoming={upcoming} paged={starts.length > 1} state={state} demo={demo} art={art} line={line} word={word} meter={meter} beat={beat} bars={bars} />;
  const cover = art.url ? <img src={art.url} alt="" /> : <span style={{ background: art.colors[0] }} />;
  const side = (d: number) => <p className={d < 0 ? "side above" : "side below"}>{d < 0 ? previous : upcoming}</p>;

  return (
    <div className={`big k${kind} ${s.eco ? 'eco' : ''} ${state.playing ? '' : 'paused'}`} style={{ '--word-beat': pulseMs + 'ms', '--veil': .32 + .42 * art.light, fontFamily: kind ? DATA.FONTS[s.font] : undefined, opacity: s.opacity / 100 } as React.CSSProperties}>
      <motion.div className="pulse over" style={{ scale: glowScale }}>
        {['var(--art)', 'var(--b)', 'var(--c)'].map((color, n) => (
          <div key={n} className="blob" style={{
            left: ['-30cqw', '40cqw', '5cqw'][n], top: ['-30cqw', '-20cqw', '10cqh'][n],
            '--tint': color, '--dx': ['28cqw', '-32cqw', '22cqw'][n],
            '--dy': ['25cqh', '30cqh', '-30cqh'][n], animationDuration: (13 + n * 4) + 's'
          } as React.CSSProperties} />
        ))}
      </motion.div>
      {scene}
      {(kind === 8 || kind === 4) && Array.from({ length: s.eco ? 10 : 40 }, (_, n) => {
        const a = n * 2.39996;
        return (
          <i key={n} className="star" style={{
            '--dx': Math.cos(a) * 70 + 'cqw', '--dy': Math.sin(a) * 70 + 'cqh',
            animationDuration: kind === 8 ? '2s' : '9s', animationDelay: -(n * .755 % (kind === 8 ? 2 : 9)) + 's'
          } as React.CSSProperties} />
        );
      })}
      {kind === 5 && Array.from({ length: s.eco ? 5 : 16 }, (_, n) => (
        <i key={n} className="float" style={{ left: (n * 61.8) % 100 + '%',
          animationDuration: (9 + n % 5) + 's', animationDelay: -n * 1.3 + 's' }}>
          {mood.length ? mood[n % mood.length] : '🎵'}
        </i>
      ))}

      {kind === 10 && <Chat reduced={reduced} pulseMs={pulseMs} end={end} lines={state.lines} line={line} word={word} settings={s} typing={typing} playing={state.playing} />}

      {kind !== 6 && kind !== 9 && kind !== 10 && (
        <div className="cover">
          <motion.div className="pulse" style={{ scale: coverScale }}>{cover}</motion.div>
        </div>
      )}

      {!s.eco && !reduced && !quick && state.playing && [0, 1, 3, 4, 5, 7].includes(kind) && Array.from({ length: 14 }, (_, n) => (
        <motion.i key={`${line}-${word}-${n}`} className="spark" initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }}
          animate={{ x: `${Math.cos(n * 0.449) * (18 + (n % 4) * 7)}cqh`, y: `${Math.sin(n * 0.449) * (14 + (n % 3) * 6)}cqh`, opacity: 0, scale: 0 }}
          transition={{ duration: 0.8, ease: 'easeOut' }} />
      ))}
      {kind !== 10 && kind !== 6 && <div className="reading-light" aria-hidden="true" />}
      {kind !== 10 && <motion.div className="stage" style={{ scale: textScale, perspective: 900 }}>
        {s.showNext && (kind === 2 || kind === 3 || kind === 6) && side(-1)}
        <div className="cueArea">
          <AnimatePresence>
            <motion.div key={`${kind}-${line}-${ONE_WORD.includes(kind) ? word : start}`} className="cueLayer"
              initial={instant ? false : { y: kind === 3 ? '4cqh' : '1.6cqh' }} animate={{ y: '0cqh' }}
              exit={{ opacity: 0, y: '-2cqh', transition: { duration: instant ? 0.04 : 0.14 } }}>
              <LineBox text={shown.join(' ')} settings={s}>
                {shown.map((w, k) => {
                  const at = ONE_WORD.includes(kind) ? word : start + k;
                  const sung = at <= word;
                  const on = at === word;
                  if (kind === 6) return (
                    <span key={k} data-singing={on}><TypedWord text={w} visible={sung} reveal={on && !instant && !s.eco} /></span>
                  );
                  const target = instant && kind === 5
                    ? { opacity: sung ? 1 : .4, scale: 1, y: 0, filter: 'blur(0px)' }
                    : instant && kind === 7
                    ? { opacity: sung ? 1 : .35, y: 0, rotate: 0, scaleY: 1 }
                    : instant && kind === 9
                      ? { opacity: sung ? 1 : .4, x: 0, skewX: 0 }
                      : look.to(sung, on, k);
                  return (
                    <motion.span key={k} data-singing={on} className={kind === 4 && sung ? "drift" : undefined}
                      style={kind === 4 ? { animationDelay: -(k % 12) * .15 + "s" } : undefined} initial={instant ? false : { ...look.from, opacity: on ? .85 : look.from.opacity }} animate={target} transition={instant ? { duration: .018 } : [5, 7, 9].includes(kind) ? { duration: Math.min(.24, pulseMs / 2000), ease: 'easeOut' } : pop}>
                      {w}
                      {kind === 5 && sung && icons[k] && (
                        <motion.em initial={instant ? false : { scale: 0, y: 30 }} animate={{ scale: on && !instant ? 1.4 : 1, y: 0, rotate: instant ? 0 : [-8, 8, 0] }} transition={{ duration: instant ? .055 : .5 }}>{icons[k]}</motion.em>
                      )}
                    </motion.span>
                  );
                })}
              </LineBox>
            </motion.div>
          </AnimatePresence>
        </div>
        {s.showNext && (kind === 2 || kind === 3) && side(1)}
      </motion.div>}

      {line < 0 && (kind !== 10 || !typing) && <div className="intro">{state.lines[0]?.text}</div>}
      {state.song?.title && (
        <aside className="badge" aria-label={s.english ? 'Track information' : 'Daladatok'}
          data-service={state.song.apple ? 'apple' : 'spotify'}>
          {art.url ? <img alt="" src={art.url} draggable={false} /> : <span aria-hidden="true">♪</span>}
          <div className="track-info">
            <div className="track-source">
              <i className="track-bars" aria-hidden="true"><i /><i /><i /><i /></i>
              {state.song.apple ? 'Apple Music' : 'Spotify'}
              {!state.playing && <em>{s.english ? 'Paused' : 'Szünet'}</em>}
            </div>
            <b title={state.song.title}>{state.song.title}</b>
            <small title={state.song.artist}>{state.song.artist || state.song.album}</small>
          </div>
        </aside>
      )}
    </div>
  );
}
