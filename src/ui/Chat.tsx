// Full-screen conversation. Word indices are always relative to the original line.
import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';


interface MessageProps {
  text: string; at: number; word: number; current: boolean;
  size: number; weight: number;
}

const Message = memo(function Message({ text, at, word, current, size, weight }: MessageProps) {
  const words = useMemo(() => text.trim().split(/\s+/), [text]);
  const { start, end } = CORE.bubblePage(words, word);
  const icons = new Set<string>();
  const page = words.slice(start, end);
  const original = page.join(' ');
  const visible = page.map((token, i) => {
    const icon = BIG.emojiFor(token);
    if (icon && !original.includes(icon)) icons.add(icon);
    return <span key={start + i} className={current && i + start === word ? 'newWord' : undefined}>
      {token}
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
    <div className={at % 2 === 0 ? 'msg mine' : 'msg'} data-active={current}
      data-page={start} data-line={at}>
      <div className="bubble" ref={box}>
        <i className="chat-skin" aria-hidden="true" />
        {start > 0 && <span className="continued" aria-hidden>…</span>}
        {visible}
      </div>
      {icons.size > 0 && <div className="react">{[...icons].slice(0, 3).map(icon =>
        <span key={icon}>{icon}</span>)}</div>}
    </div>
  );
});

type Bounds = { x: number; y: number; w: number; h: number };

// Read the final layout once, after the bubble fitting effects. Animate only
// the difference. Glyphs translate, while only their backing plate stretches.
function useConversationMotion(room: React.RefObject<HTMLDivElement | null>, line: number,
  word: number, duration: number, typing: boolean, first: number, align: number) {
  const prior = useRef(new Map<HTMLElement, Bounds>());
  const last = useRef({ line, word, typing: false, align, width: 0, height: 0 });
  const running = useRef(new Set<Animation>());
  useLayoutEffect(() => {
    const node = room.current!;
    const old = last.current;
    const width = node.clientWidth, height = node.clientHeight;
    const steady = old.width === width && old.height === height && old.align === align;
    const advance = line === old.line + 1;
    const canMove = duration > 0 && steady &&
      (advance || (line === old.line && word >= old.word && word <= old.word + 1));
    const boxes = new Map<HTMLElement, Bounds>();
    const rowList = node.querySelectorAll<HTMLElement>('.msg[data-line]');
    for (const row of rowList) {
      boxes.set(row, { x: row.offsetLeft, y: row.offsetTop, w: row.offsetWidth, h: row.offsetHeight });
      for (const el of row.querySelectorAll<HTMLElement>('.bubble > span, .react')) {
        boxes.set(el, { x: el.offsetLeft, y: el.offsetTop, w: 0, h: 0 });
      }
    }
    const animate = (el: HTMLElement, frames: Keyframe[]) => {
      const fx = el.animate(frames, { duration: duration * 1000, easing: 'cubic-bezier(.2,.8,.24,1)' });
      running.current.add(fx);
      fx.onfinish = () => running.current.delete(fx);
    };
    if (!canMove) {
      for (const animation of running.current) animation.cancel();
      running.current.clear();
    } else for (const row of rowList) {
      const from = prior.current.get(row), to = boxes.get(row)!;
      const mine = row.classList.contains('mine');
      const plate = row.querySelector<HTMLElement>('.chat-skin')!;
      if (!from) {
        if (advance && row.dataset.active === 'true') {
          const rise = old.typing ? height * .113 : height * .038;
          animate(row, [{ transform: 'translateY(' + rise + 'px)', opacity: .76 },
            { transform: 'translateY(0)', opacity: 1 }]);
          animate(plate, [{ transform: 'scale(.84,.9)' }, { transform: 'scale(1)' }]);
        }
        continue;
      }
      const dy = from.y + from.h - to.y - to.h;
      if (dy) animate(row, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }]);
      if ((from.w !== to.w || from.h !== to.h) && to.w && to.h) {
        const sx = Math.max(.74, Math.min(1.16, from.w / to.w));
        const sy = Math.max(.72, Math.min(1.15, from.h / to.h));
        animate(plate, [{ transform: 'scale(' + sx + ',' + sy + ')' }, { transform: 'scale(1)' }]);
      }
      for (const child of row.querySelectorAll<HTMLElement>('.bubble > span, .react')) {
        const before = prior.current.get(child), after = boxes.get(child)!;
        if (!before) continue;
        const x = before.x - after.x + (mine ? to.w - from.w : 0);
        const y = before.y - after.y + to.h - from.h;
        if (x || y) animate(child, [{ transform: 'translate(' + x + 'px,' + y + 'px)' },
          { transform: 'translate(0,0)' }]);
      }
    }
    prior.current = boxes;
    last.current = { line, word, typing, align, width, height };
  }, [room, line, word, duration, typing, first, align]);
  useLayoutEffect(() => () => {
    for (const animation of running.current) animation.cancel();
    running.current.clear();
  }, []);
}

interface Props {
  reduced: boolean; pulseMs: number; end: number; lines: Line[]; line: number; word: number; typing: boolean; playing: boolean; settings: Settings;
}

export function Chat({ reduced, pulseMs, end, lines, line, word, typing, playing, settings: s }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const first = Math.max(0, line - (s.showNext ? 4 : 0));
  const quiet = reduced || s.eco || !playing || pulseMs < 125 || CORE.fastCue(lines, line, false, end);
  const duration = quiet ? 0 : Math.min(pulseMs / 1450, [.16, .26, .36][s.motion]);
  useConversationMotion(room, line, word, duration, typing, first, s.align);
  const color = CORE.accent(s);
  const style = {
    '--chat-accent': s.themed ? (color ? '#' + color.toString(16).padStart(6, '0') : 'var(--art)') : '#2179fb',
    '--word-time': duration + 's',
    '--chat-size': Math.max(.75, Math.min(1.45, s.size / 56)),
    fontWeight: s.weight === 700 ? 500 : s.weight,
  } as CSSProperties;
  return (
    <div ref={room} className={'chat align-' + s.align} data-still={!duration} style={style}>
      {lines.slice(first, line + 1).map(({ text }, i) => {
        const at = first + i;
        if (!text.trim()) return null;
        return <Message key={at} at={at} text={text} current={at === line}
          word={at === line ? word : Number.MAX_SAFE_INTEGER}
          size={s.size} weight={s.weight} />;
      })}
      <div key={'dots-' + line} className={(line + 1) % 2 === 0 ? 'msg mine typing' : 'msg typing'} data-typing={typing} aria-hidden>
        {typing && <div className="bubble dots"><i /><i /><i /></div>}
      </div>
    </div>
  );
}
