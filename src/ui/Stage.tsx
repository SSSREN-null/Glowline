import { AnimatePresence, motion, useTransform, type MotionValue } from 'framer-motion';
import type { CSSProperties, RefObject } from 'react';
import { useLyricFit } from './useLyricFit';

interface Props {
  pulseMs: number; scene: React.ReactNode; reduced: boolean;
  end: number; segment: string[]; start: number; paged: boolean; previous?: string; upcoming?: string;
  state: GlowState; demo: boolean; line: number; word: number;
  bars: RefObject<HTMLDivElement | null>; meter: RefObject<HTMLDivElement | null>; beat: MotionValue<number>;
  art: { url: string; light: number; colors: string[] };
}

const modes = ['cinema', 'eclipse', 'synth', 'editorial', 'duet', 'prism', 'photo', 'stack', 'spectrum', 'minimal'] as const;
const two = (n: number) => String(n).padStart(2, '0');

// Measure the text box only on a new phrase, font load or viewport resize.
// Keep room for ascenders and for the active word's vertical motion.
function Phrase({ text, active, font, size, weight }: { text: string; active: number; font: string; size: number; weight: number }) {
  const box = useLyricFit(text, font, size, weight);
  return <div ref={box} className="phrase"><p style={{ fontWeight: weight === 700 ? undefined : weight }}>{text.split(/\s+/).map((w, j) =>
    <span key={j} className={j === active ? 'lit' : j < active ? 'past' : 'future'}>{w}</span>
  )}</p></div>;
}

export function Stage({ pulseMs, scene, reduced, end, segment, start, paged, previous, upcoming, state, demo, art, line, word, meter, beat, bars }: Props) {
  const s = state.settings;
  const mode = modes[s.bigStyle - 11];
  const song = state.song;
  const title = song?.title || (s.english ? 'Live preview' : 'Élő előnézet');
  const artist = song?.artist || 'Glowline';
  const lines = state.lines;
  const index = Math.max(0, line);
  const first = line < 0;
  const words = segment;
  const stack = mode === 'stack' && !first;
  const active = stack ? 0 : first ? -1 : word - start;
  const current = stack ? words[word] ?? words[0] : words.join(' ');
  const before = stack ? words[word - 1] ?? '' : previous;
  const after = stack ? words[word + 1] ?? '' : upcoming;
  const fast = pulseMs < 250 || reduced || !state.playing || s.eco || paged || CORE.fastCue(lines, index, stack, end);
  const id = stack ? index + '-' + word : index + ':' + start;
  const right = mode === 'duet' && index % 2 === 1;
  const direction = index % 2 ? 1 : -1;
  const entry = {
    cinema: { x: 0, y: 18, scale: 1.04 },
    eclipse: { y: 0, scale: .88, rotate: -2 * direction },
    synth: { y: 24, skewX: -11, scale: .97 },
    editorial: { x: -18, y: 0 },
    duet: { x: right ? 44 : -44, scale: .94 },
    prism: { x: 22 * direction, skewX: 9 * direction },
    photo: { y: 14, rotate: 3 * direction, scale: .96 },
    stack: { y: '6cqh', scale: .8 },
    spectrum: { y: 16, scaleY: .78 },
    minimal: { y: 6 },
  }[mode];
  const font = DATA.FONTS[s.font] || 'system-ui';
  const gain = useTransform(beat, v => s.beat && state.playing ? 1 + Math.min(1, v) * 0.095 : 1);
  const cover = art.url ? <img src={art.url} alt="" /> : <div className="record" />;
  const heading = s.english ? 'NOW PLAYING' : 'MOST SZÓL';
  const label = demo ? (s.english ? 'PREVIEW' : 'ELŐNÉZET') : state.playing ? heading : (s.english ? 'PAUSED' : 'SZÜNET');
  return (
    <div className={['big', 'show', mode, right ? 'answer' : '', !state.playing ? 'paused' : '', s.eco ? 'eco' : ''].join(' ')}
      style={{ '--word-beat': pulseMs + 'ms', '--wash': .5 - .27 * art.light, '--face': font, opacity: s.opacity / 100 } as CSSProperties}>
      <motion.div className="aura" style={{ scale: gain }} />
      <div className="set-design" aria-hidden="true">
        {mode === 'eclipse' && <motion.div className="orb" style={{ scale: gain }} />}
        {mode === 'synth' && <><div className="sun" /><div className="grid-floor" /></>}
        {mode === 'prism' && Array.from({ length: 7 }, (_, j) => <i key={j} style={{ rotate: (j * 17 - 50) + 'deg', animationDelay: -j * 1.6 + 's' }} />)}
        {mode === 'spectrum' && <div className="bars" ref={bars}>
          {Array.from({ length: s.eco ? 32 : 64 }, (_, j) => <i key={j} />)}
        </div>}
      </div>
      {scene}
      <div className="topline">
        <span className="indicator"><i />{label}</span>
        <span className="mode-name">{BIG.NAMES[s.bigStyle][s.english ? 0 : 1]}</span>
      </div>
      <div className="sleeve">{cover}{mode === 'photo' && <strong>{artist}</strong>}</div>
      <div className="lines">
        <AnimatePresence initial={false}>
          <motion.div className="verse" key={id}
            initial={fast ? false : { opacity: .35, ...entry }}
            animate={{ opacity: 1, x: 0, y: stack ? '0cqh' : 0, scale: 1, scaleY: 1, skewX: 0, rotate: 0 }}
            exit={{ opacity: 0, y: fast ? 0 : stack ? '-5cqh' : -10, transition: { duration: fast ? 0.04 : 0.13 } }}
            transition={{ duration: Math.min(stack ? .13 : .24, pulseMs / 2500), ease: [0.2, 0.75, 0.2, 1] }}>
            {s.showNext && <div className="context previous">{before}</div>}
            <Phrase text={current} active={active} font={font} size={s.size} weight={s.weight} />
            {s.showNext && <div className="context upcoming">{after}</div>}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="bottomline">
        <div className="meta">{cover}<div><strong>{title}</strong><span>{artist}</span></div></div>
        <div className="counter">{two(index + 1)} <span>/ {two(lines.length)}</span></div>
        <div className="rail" hidden={!demo && state.duration <= 0}><div ref={meter} /></div>
      </div>
    </div>
  );
}
