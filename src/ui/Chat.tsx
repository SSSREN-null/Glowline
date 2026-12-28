// Full-screen conversation. Word indices are always relative to the original line.
import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface MessageProps {
  text: string; at: number; word: number; current: boolean;
  size: number; weight: number; duration: number;
}

const Message = memo(function Message({ text, at, word, current, size, weight, duration }: MessageProps) {
  const words = useMemo(() => text.trim().split(/\s+/), [text]);
  const { start, end } = CORE.bubblePage(words, word);
  const icons = new Set<string>();
  const visible = words.slice(start, end).map((token, i) => {
    const icon = BIG.emojiFor(token);
    const fresh = icon && !icons.has(icon);
    if (icon) icons.add(icon);
    return <span key={start + i} className={current && i + start === word ? 'newWord' : undefined}>
      {token}{fresh ? ' ' + icon : ''}
    </span>;
  });
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const chat = el.parentElement!.parentElement!;
    // Reserve room for the badge, the reaction and the next typing indicator.
    const fit = () => {
      if (!el.isConnected || !chat.clientHeight) return;
      el.style.fontSize = '';
      const limit = chat.clientHeight * .60;
      if (el.offsetHeight <= limit) return;
      let hi = parseFloat(getComputedStyle(el).fontSize), lo = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (hi + lo) / 2;
        el.style.fontSize = mid + 'px';
        if (el.offsetHeight > limit) hi = mid;
        else lo = mid;
      }
      el.style.fontSize = lo + 'px';
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(chat);
    return () => observer.disconnect();
  }, [text, start, end, size, weight]);

  return (
    <motion.div className={at % 2 === 0 ? 'msg mine' : 'msg'} data-active={current}
      data-page={start} layout={duration ? 'position' : false}
      initial={current && duration ? { opacity: .6, scale: .94, y: 10 } : false}
      animate={{ opacity: current ? 1 : .72, scale: 1, y: 0 }}
      transition={{ duration, ease: [.18, .8, .25, 1] }}>
      <div className="bubble" ref={box}>
        {start > 0 && <span className="continued" aria-hidden>…</span>}
        {visible}
      </div>
      {icons.size > 0 && <div className="react">{[...icons].slice(0, 3).join('')}</div>}
    </motion.div>
  );
});

interface Props {
  pulseMs: number; end: number; lines: Line[]; line: number; word: number; typing: boolean; playing: boolean; settings: Settings;
}

export function Chat({ pulseMs, end, lines, line, word, typing, playing, settings: s }: Props) {
  const reduced = useReducedMotion();
  const first = Math.max(0, line - (s.showNext ? 4 : 0));
  const quiet = pulseMs < 210 || reduced || s.eco || !playing || CORE.fastCue(lines, line, false, end);
  const duration = quiet ? 0 : Math.min(pulseMs / 2400, [.10, .19, .28][s.motion]);
  const color = CORE.accent(s);
  const style = {
    '--chat-accent': s.themed ? (color ? '#' + color.toString(16).padStart(6, '0') : 'var(--art)') : '#2179fb',
    '--word-time': duration + 's',
    '--chat-size': Math.max(.75, Math.min(1.45, s.size / 56)),
    fontWeight: s.weight === 700 ? 500 : s.weight,
  } as CSSProperties;
  return (
    <div className={'chat align-' + s.align} style={style}>
      {lines.slice(first, line + 1).map(({ text }, i) => {
        const at = first + i;
        if (!text.trim()) return null;
        return <Message key={at} at={at} text={text} current={at === line}
          word={at === line ? word : Number.MAX_SAFE_INTEGER}
          size={s.size} weight={s.weight} duration={duration} />;
      })}
      <div className={(line + 1) % 2 === 0 ? 'msg mine typing' : 'msg typing'} data-typing={typing} aria-hidden>
        {typing && <div className="bubble dots"><i /><i /><i /></div>}
      </div>
    </div>
  );
}
