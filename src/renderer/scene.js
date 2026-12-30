// One frame of the desktop lyrics: previous, current and next line (port of Overlay::frame).
// Used by both the overlay window and the preview in the settings window.
(function (g) {
const E = g.ENGINE;
const { WHITE, SHADOW, easeOut, draw, paint, roundRect, leftOf, rainbow } = E;
const { accent, displacement, wordProgress } = g.CORE;

// First index whose start is after `now`.
const upper = (lines, now) => {
  let lo = 0;
  let hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].ms <= now) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

function softLine(ctx, line, y, alpha) {
  if (alpha < 0.005) return;
  for (const s of line.words) {
    const x = leftOf(s) - s.pad;
    paint(ctx, s.shadow, x + 1, y - s.pad + 2, alpha * 0.9, Infinity, SHADOW);
    paint(ctx, s.shadow, x, y - s.pad, alpha, Infinity, 0xf5f5ff);
  }
}

class Scene {
  constructor() {
    this.chat = new g.CHAT.Chat();
    this.cache = new Map();
    this.fade = 0;
    this.last = performance.now();
    this.born = this.last;
  }

  /** input = {settings, lines, status, track, now, playing, level} */
  frame(ctx, width, height, input) {
    const s = input.settings;
    const faces = g.DATA.FONTS;
    const t = performance.now();
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    const song = input.lines.length > 0;
    const target = input.playing ? 1 : song ? 0.45 : 0.85;
    this.fade += (target - this.fade) * Math.min(1, dt * 6);
    const fade = this.fade;
    ctx.clearRect(0, 0, width, height);
    if (song && s.big) {
      // React draws the big screen (ui/BigView.tsx).
      return;
    }
    if (song && s.style === 36) {
      this.chat.render(ctx, width, height, s, faces, input.now, fade,
        g.CHAT.snapshot(input.track, input.lines, s.showNext, input.now, input.duration > 0 ? input.duration - s.shift : 0));
      return;
    }
    const size = song ? s.size : Math.floor((s.size * 3) / 5);
    const used = new Set();
    const make = (text, sz = size) => {
      if (!text.trim()) return { words: [], left: 0, width: 0, size: sz };
      const key = [faces[s.font], sz, s.weight, width, text].join('|');
      used.add(key);
      let line = this.cache.get(key);
      if (!line) this.cache.set(key, (line = E.layout(faces[s.font], sz, s.weight, text, width)));
      return line;
    };

    let prev = '';
    let current = input.status;
    let next = '';
    let start = null;
    let end = 0;
    let before = 0;
    let after = 0;
    let index = -1;
    if (song) {
      const i = upper(input.lines, input.now);
      index = i - 1;
      const line = input.lines[index];
      current = line?.text || '♪';
      start = line ? line.ms : 0;
      end = line ? g.CORE.cueEnd(input.lines, index, input.duration > 0 ? input.duration - s.shift : 0) : input.lines[i]?.ms ?? start + 5000;
      const previous = input.lines[i - 2];
      prev = previous?.text || '';
      next = input.lines[i]?.text || '';
      before = previous ? start - previous.ms : i === 1 ? start : 0;
      if (i < input.lines.length) after = input.lines[i + 1] ? input.lines[i + 1].ms - end : 5000;
    }
    const context = s.showNext && song;
    const current_ = make(current);
    const acc = accent(s);
    const clock = (t - this.born) / 1000;
    const tint = (x) => (acc === 0 ? rainbow(x / 700 - clock * 0.12) : acc);
    const glow = acc === 0 ? rainbow(-clock * 0.12) : acc;
    const mainH = Math.floor((s.size * 4) / 3 * (song ? 1 : 0.6));
    const delta = start === null ? 0 : displacement(input.now, start, end, before, after);
    const stride = size * (context ? 1.39 : 0.5);
    const center = Math.floor((height - mainH) / 2);
    const top = center + Math.round(stride * delta);
    const focus = Math.max(0, Math.min(1, 1 - (Math.abs(delta) * 2) ** 2));
    const beat = s.beat && input.playing ? input.level : 0;
    if (context) {
      for (const [line, d] of [[make(prev), delta - 1], [make(next), delta + 1]]) {
        const a = (Math.abs(d) > 1 ? 0.44 * Math.max(0, 3 - 2 * Math.abs(d)) : 1 - 0.56 * Math.abs(d)) * fade;
        softLine(ctx, line, center + Math.round(stride * d), a);
      }
    }
    softLine(ctx, current_, top, (context ? 0.72 : 0) * (1 - focus) * fade);
    if (current_.words.length) {
      if (s.background) {
        const pad = Math.floor(size / 2);
        roundRect(ctx, current_.left - pad, top - size / 12, current_.width + pad * 2, mainH + size / 8,
          Math.min(22, mainH / 3), 0.55 * fade * focus, SHADOW);
      }
      // A gentle shade behind the words, so they stand out from the desktop.
      ctx.save();
      ctx.globalAlpha = 0.3 * fade * focus;
      ctx.shadowColor = '#05070a';
      ctx.shadowBlur = size * 0.9;
      ctx.shadowOffsetY = 10000;
      ctx.fillRect(current_.left, top + size / 3 - 10000, current_.width, mainH / 2);
      ctx.restore();
    }
    const base = { y: top, alpha: focus * fade };
    if (start === null) {
      for (const w of current_.words) draw(ctx, w, current_.size, base, WHITE);
    } else {
      const progress = index < 0 ? [1] : g.CORE.cueProgress(input.lines, index, input.now, input.duration > 0 ? input.duration - s.shift : 0);
      const done = progress.filter((p) => p >= 1).length;
      if (s.style === 5) {
        const words = current.split(/\s+/).filter(Boolean);
        const i = Math.min(done, words.length - 1);
        const word = make(words[i] || '', Math.floor((size * 3) / 2));
        const pop = easeOut((progress[i] ?? 1) * 4);
        for (const w of word.words) {
          draw(ctx, w, word.size, { y: top + (1 - pop) * size * 0.4, alpha: pop * base.alpha }, tint,
            [glow, 0.7 + beat * 1.7]);
        }
      } else {
        const w = current_.words[Math.min(done, current_.words.length - 1)];
        if (beat > 0.015 && w) {
          paint(ctx, w.glow, leftOf(w) - w.pad, top - w.pad, beat * base.alpha * 2.15, Infinity, glow);
        }
        g.STYLE.drawStyled(ctx, current_, progress, s.style, base, acc, clock);
      }
    }
    if (this.cache.size > 24) {
      for (const key of this.cache.keys()) if (!used.has(key)) this.cache.delete(key);
    }
  }
}

g.SCENE = { Scene };
})(globalThis);
