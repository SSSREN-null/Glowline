import { AnimatePresence, motion, useTransform, type MotionValue } from 'framer-motion';
import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';

interface Props {
  state: GlowState; demo: boolean; line: number; word: number;
  meter: RefObject<HTMLDivElement | null>; beat: MotionValue<number>;
  art: { url: string; colors: string[] };
}

const modes = ['cinema', 'eclipse', 'synth', 'editorial', 'duet', 'prism', 'photo', 'stack', 'spectrum', 'minimal'];
const two = (n: number) => String(n).padStart(2, '0');

// Measure the text box only on a new phrase, font load or viewport resize.
// Keep room for ascenders and for the active word's vertical motion.
function Phrase({ text, active, font, size, weight }: { text: string; active: number; font: string; size: number; weight: number }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const content = node.firstElementChild as HTMLParagraphElement;
    const fit = () => {
      if (!node.isConnected || !node.clientHeight) return;
      content.style.fontSize = '';
      let hi = parseFloat(getComputedStyle(content).fontSize) * Math.max(.65, Math.min(1.7, size / 56));
      content.style.fontSize = hi + 'px';
      if (content.scrollHeight <= node.clientHeight && content.scrollWidth <= node.clientWidth) return;
      let lo = 1;
      for (let n = 0; n < 8; n++) {
        const mid = (lo + hi) / 2;
        content.style.fontSize = mid + 'px';
        if (content.scrollHeight <= node.clientHeight && content.scrollWidth <= node.clientWidth) lo = mid;
        else hi = mid;
      }
      content.style.fontSize = lo + 'px';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    fit();
    void document.fonts.ready.then(fit);
    return () => observer.disconnect();
  }, [text, font, size, weight]);
  return <div ref={box} className="phrase"><p style={{ fontWeight: weight === 700 ? undefined : weight }}>{text.split(/\s+/).map((w, j) =>
    <span key={j} className={j === active ? 'lit' : j < active ? 'past' : 'future'}>{w}</span>
  )}</p></div>;
}

export function Stage({ state, demo, art, line, word, meter, beat }: Props) {
  const s = state.settings;
  const mode = modes[s.bigStyle - 11];
  const song = state.song;
  const title = song?.title || (s.english ? 'Live preview' : 'Élő előnézet');
  const artist = song?.artist || 'Glowline';
  const lines = state.lines;
  const index = Math.max(0, line);
  const text = lines[index]?.text.trim() || '♪';
  const first = line < 0;
  const words = text.split(/\s+/);
  const stack = mode === 'stack' && !first;
  const active = stack ? 0 : first ? -1 : word;
  const current = stack ? words[word] ?? words[0] : text;
  const before = stack ? words[word - 1] ?? '' : lines[index - 1]?.text;
  const after = stack ? words[word + 1] ?? '' : lines[index + 1]?.text;
  const id = stack ? index + '-' + word : String(index);
  const right = mode === 'duet' && index % 2 === 1;
  const font = DATA.FONTS[s.font] || 'system-ui';
  const gain = useTransform(beat, v => s.beat && state.playing ? 1 + Math.min(1, v) * 0.095 : 1);
  const bars = useTransform(beat, v => s.beat && state.playing ? 0.45 + Math.min(1, v) * 1.2 : 0.65);
  const cover = art.url ? <img src={art.url} alt="" /> : <div className="record" />;
  const heading = s.english ? 'NOW PLAYING' : 'MOST SZÓL';
  const label = demo ? (s.english ? 'PREVIEW' : 'ELŐNÉZET') : state.playing ? heading : (s.english ? 'PAUSED' : 'SZÜNET');
  return (
    <div className={['big', 'show', mode, right ? 'answer' : '', !state.playing ? 'paused' : '', s.eco ? 'eco' : ''].join(' ')}
      style={{ '--art': art.colors[0], '--b': art.colors[1], '--c': art.colors[2], '--face': font, opacity: s.opacity / 100 } as CSSProperties}>
      <motion.div className="aura" style={{ scale: gain }} />
      <div className="set-design" aria-hidden="true">
        {mode === 'eclipse' && <motion.div className="orb" style={{ scale: gain }} />}
        {mode === 'synth' && <><div className="sun" /><div className="grid-floor" /></>}
        {mode === 'prism' && Array.from({ length: 7 }, (_, j) => <i key={j} style={{ rotate: (j * 17 - 50) + 'deg', animationDelay: -j * 1.6 + 's' }} />)}
        {mode === 'spectrum' && <motion.div className="bars" style={{ scaleY: bars }}>
          {Array.from({ length: s.eco ? 32 : 64 }, (_, j) => <i key={j} style={{ height: (12 + 80 * Math.abs(Math.sin(j * 9.73))) + '%', animationDelay: -j * 0.17 + 's' }} />)}
        </motion.div>}
      </div>
      <div className="topline">
        <span className="indicator"><i />{label}</span>
        <span className="mode-name">{BIG.NAMES[s.bigStyle][s.english ? 0 : 1]}</span>
      </div>
      <div className="sleeve">{cover}{mode === 'photo' && <strong>{artist}</strong>}</div>
      <div className="lines">
        <AnimatePresence initial={false}>
          <motion.div className="verse" key={id}
            initial={{ opacity: 0, y: mode === 'duet' ? 0 : 22, x: mode === 'duet' ? (right ? 34 : -34) : 0 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, y: -16, transition: { duration: 0.13 } }}
            transition={{ duration: stack ? 0.13 : 0.28, ease: [0.2, 0.75, 0.2, 1] }}>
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
