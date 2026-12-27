// Drawing primitives and word sprites on Canvas 2D (port of render.rs and the sprite code).
(function (g) {
const { clamp } = g.CORE;
const WHITE = 0xffffff;
const SHADOW = 0x05070a;
const css = (c, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
function mix(a, b, t) {
  const k = Math.round(clamp(t, 0, 1) * 256);
  const ch = (s) => ((((a >> s) & 255) * (256 - k) + ((b >> s) & 255) * k) >> 8) << s;
  return ch(16) | ch(8) | ch(0);
}
const STOPS = [0xff5f6d, 0xffc24b, 0x6ee7a0, 0x45d4ff, 0x9b8cff, 0xff6fd8];
function rainbow(hue) {
  const p = (((hue % 1) + 1) % 1) * STOPS.length;
  const i = Math.floor(p) % STOPS.length;
  return mix(STOPS[i], STOPS[(i + 1) % STOPS.length], p % 1);
}
const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
const fontCss = (face, size, weight) => `${weight} ${size}px "${face}", "Segoe UI", sans-serif`;
const meter = canvas(1, 1).getContext('2d');
function measure(face, size, weight, text) {
  meter.font = fontCss(face, size, weight);
  return meter.measureText(text);
}

function blurred(mask, pad, radius) {
  const c = canvas(mask.width + pad * 2, mask.height + pad * 2);
  const x = c.getContext('2d');
  x.filter = `blur(${radius}px)`;
  x.drawImage(mask, pad, pad);
  return c;
}

/** One word ready to draw: sharp shape, soft shadow and wide glow. */
function sprite(face, size, weight, word) {
  const m = measure(face, size, weight, word);
  const width = Math.ceil(m.width);
  const margin = Math.floor(size / 6) + 2;
  const ascent = Math.ceil(m.fontBoundingBoxAscent || size);
  const height = ascent + Math.ceil(m.fontBoundingBoxDescent || size * 0.3);
  const text = canvas(width + margin * 2, height);
  const t = text.getContext('2d', { willReadFrequently: true });
  t.font = fontCss(face, size, weight);
  t.fillStyle = '#fff';
  t.fillText(word, margin, ascent);
  const pad = Math.floor(size / 3);
  let prefix = '';
  const letters = [...word].map((ch) => Math.ceil(measure(face, size, weight, (prefix += ch)).width));
  return {
    x: 0, width, pad, text, letters,
    shadow: blurred(text, pad, Math.max(1, size / 24)),
    glow: blurred(text, pad, Math.max(2, size / 9)),
  };
}
/** Left edge of the sprite bitmap on screen. */
const leftOf = (s) => s.x - Math.floor((s.text.width - s.width) / 2);

/** A centered line of words, shrunk until it fits. */
function layout(face, size, weight, text, screen) {
  const full = measure(face, size, weight, text).width;
  if (full > screen - 100) size = Math.max(12, Math.floor((size * (screen - 100)) / Math.max(1, full)));
  const words = text.split(/\s+/).filter(Boolean).map((w) => sprite(face, size, weight, w));
  const space = Math.floor((size * 3) / 10);
  const width = words.reduce((a, w) => a + w.width + space, -space);
  const left = Math.floor((screen - width) / 2);
  let x = left;
  for (const w of words) {
    w.x = x;
    x += w.width + space;
  }
  return { words, left, width: Math.max(0, width), size };
}
function centerAt(line, cx) {
  const dx = Math.floor(cx - line.width / 2) - line.left;
  line.left += dx;
  for (const w of line.words) w.x += dx;
}

const scratch = canvas(1, 1);
const tinted = new WeakMap();
function solid(mask, color) {
  let map = tinted.get(mask);
  if (!map) tinted.set(mask, (map = new Map()));
  let c = map.get(color);
  if (!c) {
    if (map.size > 24) map.clear();
    c = canvas(mask.width, mask.height);
    const x = c.getContext('2d');
    x.fillStyle = css(color);
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(mask, 0, 0);
    map.set(color, c);
  }
  return c;
}
/** The mask filled with a color, or with a function of the screen x. */
function colored(mask, x, color) {
  if (typeof color === 'number') return solid(mask, color);
  const n = clamp(Math.ceil(mask.width / 12), 2, 24);
  const stops = [];
  for (let i = 0; i <= n; i++) stops.push(color(Math.round(x + (mask.width * i) / n)));
  if (stops.every((s) => s === stops[0])) return solid(mask, stops[0]);
  scratch.width = mask.width;
  scratch.height = mask.height;
  const s = scratch.getContext('2d');
  const grad = s.createLinearGradient(0, 0, mask.width, 0);
  stops.forEach((c, i) => grad.addColorStop(i / n, css(c)));
  s.fillStyle = grad;
  s.fillRect(0, 0, mask.width, mask.height);
  s.globalCompositeOperation = 'destination-in';
  s.drawImage(mask, 0, 0);
  return scratch;
}
function paint(ctx, mask, x, y, strength, clip, color) {
  if (!(strength > 0.003)) return;
  const img = colored(mask, x, color);
  ctx.save();
  if (clip !== Infinity) {
    ctx.beginPath();
    ctx.rect(-1e5, -1e5, 1e5 + clip, 2e5);
    ctx.clip();
  }
  // Strengths above 1 build up the coverage.
  for (let left = Math.min(strength, 4); left > 0.003; left -= 1) {
    ctx.globalAlpha *= Math.min(1, left);
    ctx.drawImage(img, x, y);
    ctx.globalAlpha /= Math.min(1, left);
  }
  ctx.restore();
}
/** Sharp word with shadow and optional glow. look = {y, alpha}. */
function draw(ctx, s, size, look, color, glow = null, clip = Infinity) {
  const x = leftOf(s);
  const bx = x - s.pad;
  const by = look.y - s.pad;
  const wide = clip + s.pad;
  if (glow) paint(ctx, s.glow, bx, by, glow[1] * look.alpha, wide, glow[0]);
  paint(ctx, s.shadow, bx + size / 30, by + size / 18, 0.9 * look.alpha, wide, SHADOW);
  paint(ctx, s.shadow, bx, by, 0.8 * look.alpha, wide, SHADOW);
  paint(ctx, s.text, x, look.y, look.alpha, clip, color);
}

function roundRect(ctx, x, y, w, h, r, alpha, fill) {
  if (w <= 0 || h <= 0 || !(alpha > 0)) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.fillStyle = typeof fill === 'number' ? css(fill) : fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fill();
  ctx.restore();
}
function gradientX(ctx, x, w, color) {
  const g2 = ctx.createLinearGradient(x, 0, x + Math.max(1, w), 0);
  for (let i = 0; i <= 8; i++) g2.addColorStop(i / 8, css(color(Math.round(x + (w * i) / 8))));
  return g2;
}

const dots = new Map();
/** A round spark: a bright middle with light around it. */
function spark(ctx, cx, cy, r, color, alpha) {
  if (!(alpha > 0.004) || !(r > 0)) return;
  const key = color & 0xf8f8f8;
  let dot = dots.get(key);
  if (!dot) {
    if (dots.size > 200) dots.clear();
    dot = canvas(64, 64);
    const x = dot.getContext('2d');
    const rg = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 6; i++) rg.addColorStop(i / 6, css(key | ((key >> 5) & 0x070707), (1 - i / 6) ** 2));
    x.fillStyle = rg;
    x.fillRect(0, 0, 64, 64);
    dots.set(key, dot);
  }
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.drawImage(dot, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

g.ENGINE = { WHITE, SHADOW, css, mix, rainbow, easeOut, canvas, fontCss, measure, sprite, leftOf, layout,
  centerAt, colored, paint, draw, roundRect, gradientX, spark };
})(globalThis);
