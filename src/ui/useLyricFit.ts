import { useLayoutEffect, useRef } from 'react';

// Measure layout, never the transient transforms of animated words.
// The first child is the only phrase in this box, even during a crossfade.
export function useLyricFit(text: string, font: string, size: number, weight: number) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const content = node.firstElementChild as HTMLElement;
    let active = true;
    let last = '';
    function fit(force = false) {
      if (!active || !node.isConnected || !node.clientHeight || !node.clientWidth) return;
      const key = node.clientWidth + ':' + node.clientHeight;
      if (!force && key === last) return;
      last = key;
      content.style.fontSize = '';
      let hi = parseFloat(getComputedStyle(content).fontSize) * Math.max(.65, Math.min(1.7, size / 56));
      const fits = (value: number) => {
        content.style.fontSize = value + 'px';
        // Scroll bounds include the incoming slide/rotation. Use the actual
        // flow height and widths instead, independent of the animation phase.
        return content.offsetHeight <= node.clientHeight &&
          content.offsetWidth <= node.clientWidth;
      };
      if (fits(hi)) return;
      let lo = 1;
      for (let n = 0; n < 9; n++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      content.style.fontSize = lo + 'px';
    }
    const observer = new ResizeObserver(() => fit());
    observer.observe(node);
    fit();
    if (document.fonts.status === 'loading') void document.fonts.ready.then(() => fit(true));
    return () => { active = false; observer.disconnect(); };
  }, [text, font, size, weight]);
  return box;
}
