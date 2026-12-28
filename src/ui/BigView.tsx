// The big screen lyrics: React draws the words, Framer Motion moves them.
import { AnimatePresence, motion, useReducedMotion, useSpring, useTransform, type TargetAndTransition } from 'framer-motion';
import { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { useLyricFit } from './useLyricFit';
import { Stage } from './Stage';
import { Chat } from './Chat';

interface Look { from: TargetAndTransition; to: (sung: boolean, on: boolean, k: number) => TargetAndTransition }
const pop = { type: 'spring', stiffness: 380, damping: 17, mass: 0.8 } as const;
const fade = (sung: boolean) => ({ opacity: sung ? 1 : 0.3, filter: sung ? 'blur(0px)' : 'blur(3px)' });
const hidden = { opacity: 0, filter: 'blur(14px)' };

const LOOKS: Look[] = [
  { from: { ...hidden, y: 30 }, to: (sung, on) => ({ ...fade(sung), y: on ? '-.09em' : '0em', scale: on ? 1.08 : 1, color: on ? '#ffebbd' : '#ffffff' }) },
  { from: { ...hidden, scale: 3.2, rotate: -14 }, to: () => ({ opacity: 1, filter: 'blur(0px)', scale: 1, rotate: 0 }) },
  { from: { ...hidden, x: 90, rotateY: 60 }, to: (sung, on) => ({ ...fade(sung), x: 0, rotateY: 0, scale: on ? 1.12 : 1 }) },
  { from: { ...hidden, rotateX: -90 }, to: (sung, on) => ({ ...fade(sung), rotateX: 0, y: on ? -10 : 0 }) },
  { from: { ...hidden, y: 90 }, to: (sung, _on, k) => (sung
    ? { opacity: 1, filter: 'blur(0px)', y: [0, -18, 0], rotate: [-2, 2, -2], transition: { y: { repeat: Infinity, duration: 2, delay: k * 0.15 }, rotate: { repeat: Infinity, duration: 3, delay: k * 0.1 } } }
    : { opacity: 0.18, filter: 'blur(5px)', y: 40 }) },
  { from: { ...hidden, scale: 0.4 }, to: (sung, on) => ({ ...fade(sung), scale: on ? 1.25 : 1, y: on ? [0, -22, 0] : 0 }) },
  { from: {}, to: () => ({}) },
  { from: { opacity: 0, y: '-70cqh', rotate: -40 }, to: (sung) => (sung ? { opacity: 1, y: 0, rotate: 0, scaleY: [1, 1, 0.6, 1.15, 1] } : { opacity: 0, y: '-70cqh', rotate: -40 }) },
  { from: { ...hidden, scale: 0.02, rotate: 25 }, to: () => ({ opacity: 1, filter: 'blur(0px)', scale: 1, rotate: 0 }) },
  { from: { opacity: 0, x: -60, skewX: 45 }, to: (sung, on) => ({ opacity: sung ? 1 : 0.3, x: on ? [-30, 22, -12, 6, 0] : 0, skewX: on ? [35, -25, 12, 0] : 0 }) },
];
const ONE_WORD = [1, 8];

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
  const [at, setAt] = useState(() => ({ ...CORE.lyricAt(state.lines, state.position - state.settings.shift), typing: false }));
  useLayoutEffect(() => {
    let timer = 0;
    const tick = () => {
      const since = state.playing ? Math.max(0, Date.now() - state.updatedAt) : 0;
      const duration = demo ? state.lines.length * 2200 : state.duration;
      const position = demo ? since % Math.max(1, duration)
        : Math.max(0, state.position + since + state.correction * Math.min(since, 1000) / 1000);
      if (meter.current) meter.current.style.transform = 'scaleX(' + (duration ? Math.min(1, position / duration) : 0) + ')';
      const now = position - (demo ? 0 : state.settings.shift);
      const next = CORE.lyricAt(state.lines, now);
      const typing = state.settings.bigStyle === 10 && CORE.bubbleTyping(state.lines, next.line, now, state.playing);
      setAt(old => old.line === next.line && old.word === next.word && old.typing === typing ? old : { ...next, typing });
      if (state.playing) timer = window.setTimeout(tick, state.settings.eco ? 55 : 24);
    };
    tick();
    return () => clearTimeout(timer);
  }, [state, demo]);
  return { ...at, meter };
}

/** Cover pixels (base64 BGRA) as a picture and its three main colors. */
function useArt(state: GlowState) {
  const cover = state.song?.cover;
  const portrait = state.song?.portrait?.pixels ?? null;
  return useMemo(() => {
    const n = CORE.accent(state.settings) || 0xa855f7;
    const own = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const css = (c: number[]) => `rgb(${c.join()})`;
    const side = CORE.artSide(cover);
    const pixels = side ? cover : portrait;
    const size = side || CORE.artSide(portrait);
    if (!pixels || !size) return { url: '', colors: [css(own), '#3b4cca', '#c2367a'] };
    const bytes = atob(pixels);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(size, size);
    const bins = new Map<number, number[]>(); // [r, g, b, count, score]
    for (let i = 0; i < size * size * 4; i += 4) {
      const r = bytes.charCodeAt(i + 2), g = bytes.charCodeAt(i + 1), b = bytes.charCodeAt(i);
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
      // Sample one out of each 2x2 block only for the palette.
      if (size === 256 && ((i / 4) % 2 || Math.floor(i / 1024) % 2)) continue;
      const key = ((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6);
      const bin = bins.get(key) ?? [0, 0, 0, 0, 0];
      bins.set(key, [bin[0] + r, bin[1] + g, bin[2] + b, bin[3] + 1, bin[4] + 20 + Math.max(r, g, b) - Math.min(r, g, b)]);
    }
    ctx.putImageData(image, 0, 0);
    const found: number[][] = [];
    for (const [r, g, b, count] of [...bins.values()].sort((x, y) => y[4] - x[4])) {
      const c = [r, g, b].map((v) => Math.round(v / count));
      if (found.every((f) => f.reduce((sum, v, k) => sum + Math.abs(v - c[k]), 0) > 70)) found.push(c);
      if (found.length === 3) break;
    }
    // A one-color cover gets lighter and darker shades of that color.
    while (found.length < 3) found.push(found[0].map((v) => Math.round(found.length === 1 ? v * 0.55 : v + (255 - v) * 0.3)));
    return { url: canvas.toDataURL(), colors: found.map(css) };
  }, [cover, portrait, state.settings.color, state.settings.custom]);
}

function LineBox({ text, settings, children }: { text: string; settings: Settings; children: React.ReactNode }) {
  const ref = useLyricFit(text, DATA.FONTS[settings.font], settings.size, settings.weight);
  return <div ref={ref} className="lineBox"><p className="line"
    style={{ fontWeight: settings.weight === 700 ? undefined : settings.weight }}>{children}</p></div>;
}

export function BigView({ state, demo = false }: { state: GlowState; demo?: boolean }) {
  return <Screen key={JSON.stringify([state.song?.title, state.song?.artist, state.settings.bigStyle, demo])} state={state} demo={demo} />;
}

function Screen({ state, demo }: { state: GlowState; demo: boolean }) {
  const s = state.settings;
  const reduced = useReducedMotion();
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
    if (!live) return;
    sinks.add(pulse);
    return () => { sinks.delete(pulse); };
  }, [live, beat, s.eco]);
  const by = (max: number) => (x: number) => 1 + (s.beat && state.playing ? x * max : 0);
  const glowScale = useTransform(beat, by(0.18));
  const coverScale = useTransform(beat, by(0.075));
  const textScale = useTransform(beat, by(0.026));
  const kind = s.bigStyle;
  const { line, word, meter, typing } = useWord(state, demo);
  const art = useArt(state);
  const text = state.lines[line]?.text?.trim() || '♪';
  const words = text.split(/\s+/).filter(Boolean);
  const look = LOOKS[kind] ?? LOOKS[0];
  const shown = ONE_WORD.includes(kind) ? [words[word] ?? words[0]] : words;
  const icons = kind === 5 ? words.map(BIG.emojiFor) : [];
  const fast = CORE.fastCue(state.lines, line, ONE_WORD.includes(kind));
  const mood = icons.filter((icon, k): icon is string => Boolean(icon) && k <= word);

  if (kind >= 11) return <Stage state={state} demo={demo} art={art} line={line} word={word} meter={meter} beat={beat} bars={bars} />;
  const cover = art.url ? <img src={art.url} alt="" /> : <span style={{ background: art.colors[0] }} />;
  const side = (d: number) => <p className={d < 0 ? "side above" : "side below"}>{state.lines[line + d]?.text}</p>;

  return (
    <div className={`big k${kind} ${s.eco ? 'eco' : ''} ${state.playing ? '' : 'paused'}`} style={{ '--art': art.colors[0], fontFamily: kind ? DATA.FONTS[s.font] : undefined, opacity: s.opacity / 100 } as React.CSSProperties}>
      <motion.div className="pulse over" style={{ scale: glowScale }}>
        {art.colors.map((color, n) => (
          <motion.div key={n} className="blob" style={{ left: ['-30cqw', '40cqw', '5cqw'][n], top: ['-30cqw', '-20cqw', '10cqh'][n] }}
            animate={{ backgroundColor: color, x: ['0cqw', ['28cqw', '-32cqw', '22cqw'][n], '0cqw'], y: ['0cqh', ['25cqh', '30cqh', '-30cqh'][n], '0cqh'], scale: [1, 1.3, 0.85, 1] }}
            transition={{ default: { duration: 13 + n * 4, repeat: Infinity, ease: 'easeInOut' }, backgroundColor: { duration: 1.5 } }} />
        ))}
      </motion.div>
      {(kind === 8 || kind === 4) && Array.from({ length: s.eco ? 10 : 40 }, (_, n) => {
        const a = n * 2.39996;
        return (
          <motion.i key={n} className="star" animate={{ x: [0, `${Math.cos(a) * 70}cqw`], y: [0, `${Math.sin(a) * 70}cqh`], opacity: [0, 1] }}
            transition={{ duration: kind === 8 ? 2 : 9, delay: (n * 0.755) % 2, repeat: Infinity, ease: 'easeIn' }} />
        );
      })}
      {kind === 5 && Array.from({ length: s.eco ? 5 : 16 }, (_, n) => (
        <motion.i key={n} className="float" style={{ left: `${(n * 61.8) % 100}%` }} animate={{ y: ['110cqh', '-20cqh'], rotate: [-20, 20] }}
          transition={{ duration: 9 + (n % 5), delay: -n * 1.3, repeat: Infinity, ease: 'linear' }}>
          {mood.length ? mood[n % mood.length] : '🎵'}
        </motion.i>
      ))}

      {kind === 10 && <Chat lines={state.lines} line={line} word={word} settings={s} typing={typing} playing={state.playing} />}

      {kind !== 6 && kind !== 9 && kind !== 10 && (
        <motion.div className="cover" animate={kind === 2 && state.playing ? { rotate: 360 } : { scale: state.playing ? [1, 1.03, 1] : 1 }}
          transition={kind === 2 ? { duration: 4, repeat: Infinity, ease: 'linear' } : { duration: 1.2, repeat: Infinity }}>
          <motion.div className="pulse" style={{ scale: coverScale }}>{cover}</motion.div>
        </motion.div>
      )}

      {!s.eco && state.playing && [0, 1, 3, 4, 5, 7].includes(kind) && Array.from({ length: 14 }, (_, n) => (
        <motion.i key={`${line}-${word}-${n}`} className="spark" initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }}
          animate={{ x: `${Math.cos(n * 0.449) * (18 + (n % 4) * 7)}cqh`, y: `${Math.sin(n * 0.449) * (14 + (n % 3) * 6)}cqh`, opacity: 0, scale: 0 }}
          transition={{ duration: 0.8, ease: 'easeOut' }} />
      ))}
      {kind !== 10 && <motion.div className="stage" style={{ scale: textScale, perspective: 900 }}>
        {s.showNext && (kind === 2 || kind === 3 || kind === 6) && side(-1)}
        <div className="cueArea">
          <AnimatePresence>
            <motion.div key={`${kind}-${line}-${ONE_WORD.includes(kind) ? word : ''}`} className="cueLayer"
              initial={fast ? false : { y: kind === 3 ? '4cqh' : '1.6cqh' }} animate={{ y: '0cqh' }}
              exit={{ opacity: 0, y: '-2cqh', transition: { duration: fast ? 0.04 : 0.14 } }}>
              <LineBox text={shown.join(' ')} settings={s}>
                {shown.map((w, k) => {
                  const at = ONE_WORD.includes(kind) ? word : k;
                  const sung = at <= word;
                  const on = at === word;
                  return (
                    <motion.span key={k} initial={fast ? false : look.from} animate={look.to(sung, on, k)} transition={[5, 7, 9].includes(kind) ? { duration: 0.3, ease: 'easeOut' } : pop}>
                      {kind === 6
                        ? [...w].map((ch, i) => (
                          <motion.b key={i} initial={{ opacity: 0 }} animate={{ opacity: sung ? 1 : 0 }} transition={{ delay: on && !fast && state.playing ? i * Math.min(.035, .14 / w.length) : 0, duration: 0 }}>{ch}</motion.b>
                        ))
                        : w}
                      {kind === 5 && sung && icons[k] && (
                        <motion.em initial={{ scale: 0, y: 30 }} animate={{ scale: on ? 1.4 : 1, y: 0, rotate: [-8, 8, 0] }} transition={{ duration: 0.5 }}>{icons[k]}</motion.em>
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
        <motion.div className="badge" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          {cover}<div><b>{state.song.title}</b><small>{state.song.artist}</small></div>
        </motion.div>
      )}
    </div>
  );
}
