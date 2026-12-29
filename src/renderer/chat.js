// Messages mode (port of chat.rs).
(function (g) {
const E = g.ENGINE;
const { WHITE, css, mix, rainbow, easeOut, roundRect, paint, leftOf } = E;
const { clamp, accent, cueProgress } = g.CORE;
const BLUE = 0x087dfa;

function bubble(ctx, x, y, w, h, right, tail, a, r, blue) {
  const color = right ? blue : 0x25252a;
  ctx.save();
  if (tail) {
    for (let j = 0; j < r; j++) {
      const t = j / r;
      const len = Math.round(r * (1 - t * t));
      const inset = Math.floor(r * (0.25 - 0.37 * t * t));
      roundRect(ctx, right ? x + w - inset - len : x + inset, y + h - (r * 2) / 3 + j, len, 1.2, 0, a, color);
    }
  }
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, css(mix(color, WHITE, 0.064)));
  grad.addColorStop(1, css(color));
  roundRect(ctx, x, y, w, h, r, a, grad);
  ctx.restore();
}
function sample(ctx, line, progress, base) {
  const pad = Math.floor(line.size / 2);
  bubble(ctx, line.left - pad, base.y - pad / 2, line.width + pad * 2, (line.size * 7) / 4, true, true,
    base.alpha, pad, BLUE);
  line.words.forEach((s, i) => paint(ctx, s.text, leftOf(s), base.y,
    base.alpha * (0.25 + 0.75 * easeOut((progress[i] || 0) * 3)), Infinity, WHITE));
}

/** Wraps a line into rows, shrinking until it fits, then rasterizes the words. */
function message(text, time, end, index, face, weight, sz, room, maxH) {
  for (;;) {
    const width = (t) => Math.ceil(E.measure(face, sz, weight, t).width);
    const pieces = [], owners = [];
    let tokenIndex = 0;
    for (const token of text.split(/\s+/).filter(Boolean)) {
      let part = '';
      for (const ch of token) {
        if (part && width(part + ch) > room) {
          pieces.push(part);
          owners.push(tokenIndex);
          part = ch;
        } else part += ch;
      }
      if (part) { pieces.push(part); owners.push(tokenIndex); }
      tokenIndex++;
    }
    const lineH = Math.ceil(Math.max((sz * 5) / 4, sz * 1.3));
    const rows = [];
    const cols = [];
    let x = 0;
    let y = 0;
    let max = 0;
    for (const t of pieces) {
      const tw = width(t);
      if (x > 0 && x + tw > room) {
        y += lineH;
        x = 0;
      }
      cols.push(x);
      rows.push(y);
      x += tw;
      max = Math.max(max, x);
      x += Math.floor(sz / 4);
    }
    if ((max <= room && y + lineH <= maxH) || sz <= 10) {
      const words = pieces.map((t, i) => Object.assign(E.sprite(face, sz, weight, t), { x: cols[i] }));
      return { words, rows, owners, width: max + (sz * 3) / 2,
        height: Math.min(y + lineH, maxH) + (sz * 3) / 4, sz, text, time, end, index };
    }
    sz = Math.max(10, Math.floor((sz * 9) / 10));
  }
}

// Cache only the non-empty indices. Keep original cue boundaries and
// word timestamps even when a blank line separates two messages.
const messageIndices = new WeakMap();
function snapshot(title, lines, showNext, now, end = 0) {
  let indices = messageIndices.get(lines);
  if (!indices) {
    indices = [];
    lines.forEach((cue, i) => { if (cue.text.trim()) indices.push(i); });
    messageIndices.set(lines, indices);
  }
  let lo = 0, hi = indices.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (lines[indices[mid]].ms <= now) lo = mid + 1;
    else hi = mid;
  }
  const list = [];
  for (let index = Math.max(0, lo - (showNext ? 6 : 1)); index <= lo && index < indices.length; index++) {
    const source = indices[index];
    list.push({ ...lines[source], index, source, end: g.CORE.cueEnd(lines, source, end) });
  }
  return { title, list, lines, end };
}

const map = E.canvas(1, 1);
function route(ctx, x, y, w, h, a, p) {
  if (map.width !== Math.ceil(w) || map.height !== Math.ceil(h)) {
    map.width = Math.ceil(w);
    map.height = Math.ceil(h);
    const c = map.getContext('2d');
    const image = c.createImageData(map.width, map.height);
    const road = (q) => Math.abs((((q + 0.5) % 1) + 1) % 1 - 0.5);
    for (let py = 0; py < map.height; py++) {
      for (let px = 0; px < map.width; px++) {
        const u = px / w;
        const v = py / h;
        const xx = (u * w) / h;
        const i = xx * 3.8 + v * 1.35;
        const j = v * 5 - xx * 1.8;
        let rgb = (((Math.floor(i) + Math.floor(j) * 3) % 7) + 7) % 7 < 1 ? 0x274344 : 0x29354b;
        if (road(i) < 0.06 || road(j) < 0.07) rgb = 0x445470;
        if (road((xx - v * 0.54) * 0.56) < 0.022) rgb = 0x566785;
        if (Math.abs(u - 0.64 - 0.07 * Math.sin(v * 4)) < 0.033) rgb = 0x16396a;
        image.data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], (py * map.width + px) * 4);
      }
    }
    c.putImageData(image, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h * 0.22);
  ctx.clip();
  ctx.drawImage(map, x, y);
  ctx.restore();
  const pts = [[0.1, 0.62], [0.24, 0.39], [0.31, 0.65], [0.48, 0.35], [0.52, 0.57], [0.74, 0.65], [0.84, 0.43]];
  const dot = (u, v, r, col) => roundRect(ctx, x + u * w - r, y + v * h - r, 2 * r, 2 * r, r, a, col);
  const r = Math.max(2, h / 28);
  const at = (q) => {
    const z = q * 6;
    const i = Math.min(5, Math.floor(z));
    const t = z - i;
    return [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])];
  };
  for (let i = 0; i <= w / 2; i++) {
    const q = (i * 2) / w;
    if (q <= 1) dot(...at(q), r, q <= p ? 0x188bff : 0x2454aa);
  }
  const [u, v] = at(p);
  dot(u, v, r * 2 + 2, WHITE);
  dot(u, v, r * 2, 0x138bff);
  dot(0.84, 0.32, r * 3, 0xff504c);
  dot(0.84, 0.32, r, WHITE);
}

const outgoing = (i) => i > 0 && Math.floor((i - 1) / 2) % 2 === 1;
const settle = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

class Chat {
  constructor() {
    this.key = '';
    this.items = [];
    this.caption = null;
  }

  render(ctx, w, h, s, faces, now, fade, { title, list, lines, end }) {
    let blue = BLUE;
    if (s.themed) blue = mix(accent(s) === 0 ? rainbow(now / 9000) : accent(s), 0x080d29, 0.27);
    const unit = Math.floor(Math.max(12, Math.min((s.size * 3) / 4, h / 10, w / 15)));
    const key = [title, s.font, s.weight, w, unit, h].join('|');
    if (key !== this.key) {
      this.items = [];
      let label = [...title].slice(0, 78).join('');
      const room = (w * 2) / 3 - 32;
      if (E.measure('Segoe UI', (unit * 2) / 3, s.weight, label).width > room) {
        while (label && E.measure('Segoe UI', (unit * 2) / 3, s.weight, label).width > room) label = label.slice(0, -1);
        label += '…';
      }
      this.caption = E.layout('Segoe UI', Math.floor((unit * 2) / 3), s.weight, label, (w * 2) / 3 + 100);
      this.key = key;
    }
    this.items = this.items.filter((m) => list.some((l) =>
      l.ms === m.time && l.index === m.index && l.end === m.end && l.text === m.text));
    for (const l of list) {
      if (this.items.every((m) => m.index !== l.index)) {
        this.items.push(message(l.text, l.ms, l.end, l.index, s.font === 0 ? 'Segoe UI' : faces[s.font], s.weight,
          unit, (w * 3) / 4 - unit * 2, (h * 45) / 100));
      }
    }
    this.items.sort((a, b) => a.index - b.index);
    const visible = this.items.filter((m) => m.time <= now);
    const gap = Math.floor((unit * 2) / 5);
    const last = visible[visible.length - 1];
    const drawCaption = (cx, y, a, color) => {
      E.centerAt(this.caption, cx);
      for (const word of this.caption.words) paint(ctx, word.text, leftOf(word), y, a, Infinity, color);
    };
    if (!last) {
      const bw = Math.min(w - 2 * gap, Math.max(unit * 5, this.caption.width + unit * 4));
      const y = h - 2 * unit - gap;
      bubble(ctx, gap, y, bw, 2 * unit, false, true, fade, unit, blue);
      drawCaption(gap + (unit * 3) / 4 + this.caption.width / 2, y + (unit * 3) / 5, fade, WHITE);
      for (let j = 0; j < 3; j++) {
        const r = Math.max(2, unit / 8);
        const lift = Math.sin(now / 190 - j) * unit * 0.1;
        roundRect(ctx, gap + bw - (unit * (9 - 2 * j)) / 4, y + unit - r + lift, 2 * r, 2 * r, r, fade, 0xa7c9ff);
      }
      return;
    }
    const speed = [0.58, 1, 1.4][s.motion];
    const intro = settle((now - last.time) / Math.min((last.end - last.time) * 0.46 || 1, 340 * speed));
    let bottom = h - gap;
    const next = this.items[visible.length];
    if (s.showNext && next) {
      const span = Math.min((next.time - last.time) * 0.42, 380 * speed) || 1;
      const t = clamp(1 - (next.time - now) / span, 0, 1);
      bottom -= Math.round((next.height + gap) * t * t * t * (10 + t * (-15 + 6 * t)));
      if (t > 0.68) {
        const k = settle((t - 0.68) / 0.32);
        const right = outgoing(next.index);
        const scale = 0.56 + 0.38 * k;
        const width = next.width * scale;
        const height = next.height * scale;
        bubble(ctx, right ? w - gap - width : gap, h - gap - height, width, height, right, true, fade * k * 0.94,
          next.sz * 0.8 * scale, blue);
      }
    }
    for (let n = visible.length - 1; n >= 0 && bottom >= 0; n--) {
      const m = visible[n];
      const first = m.index === 0;
      const right = outgoing(m.index);
      const active = m.index === last.index;
      const a = fade * (active ? 0.94 + 0.06 * intro : 1);
      const size = m.sz;
      const bw = first ? Math.max(m.width, (w * 3) / 4) : m.width;
      const mapH = first ? unit * 3 : 0;
      const footer = first ? unit : 0;
      const bh = m.height + mapH + footer;
      const y = bottom - bh;
      const x = right ? w - gap - bw : gap;
      ctx.save();
      if (active && intro < 1) {
        const anchor = right ? x + bw : x;
        ctx.translate(anchor, bottom);
        ctx.scale(0.94 + 0.06 * intro, 0.94 + 0.06 * intro);
        ctx.translate(-anchor, -bottom);
      }
      if (s.background) {
        ctx.shadowColor = `rgba(0,0,0,${a * 0.6})`;
        ctx.shadowBlur = size;
      }
      bubble(ctx, x, y, bw, bh, right, !first && (active || m.index % 2 === 0), a, (size * 4) / 5, blue);
      ctx.shadowColor = 'transparent';
      if (first) {
        route(ctx, x, y, bw, mapH, a, clamp((now - m.time) / 2400, 0, 1));
        drawCaption(x + (size * 3) / 4 + this.caption.width / 2, bottom - footer, a * 0.74, 0xd4d4dc);
      }
      const source = list.find(l => l.index === m.index).source;
      const timed = cueProgress(lines, source, now, end);
      const progress = m.owners.map(i => timed[i] ?? 1);
      let at = 0;
      while (at < progress.length && progress[at] >= 1) at++;
      at = Math.min(at, m.rows.length - 1);
      const tall = m.height - (size * 3) / 4;
      const scrolls = (m.rows[m.rows.length - 1] || 0) + (size * 5) / 4 > tall;
      const offset = scrolls ? Math.max(0, (m.rows[at] || 0) + (size * 3) / 2 - tall) : 0;
      m.words.forEach((word, pos) => {
        const p = progress[pos] || 0;
        const current = m.owners[pos] === m.owners[at];
        const row = m.rows[pos] - offset;
        if (row < 0 || row + word.text.height > m.height) return;
        let t = 0;
        if (active && current && pos > 0) t = 0.6 + 0.4 * easeOut(p * 5);
        else if (!active || current || p >= 1) t = 1;
        const xx = x + (size * 3) / 4 + leftOf(word);
        const yy = y + mapH + (size * 3) / 8 + row + (1 - t) * size * 0.055;
        if (current && active) {
          paint(ctx, word.shadow, xx - word.pad, yy - word.pad,
            a * 0.55 * Math.max(0, Math.sin(p * Math.PI)), Infinity, WHITE);
        }
        paint(ctx, word.text, xx, yy, a * (active ? 0.56 + 0.44 * t : 0.91), Infinity, WHITE);
      });
      ctx.restore();
      bottom = y - gap;
    }
    // Fade out the top of the stack.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const top = ctx.createLinearGradient(0, 0, 0, unit);
    top.addColorStop(0, 'rgba(0,0,0,1)');
    top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, unit);
    ctx.restore();
  }
}

g.CHAT = { Chat, sample, snapshot };
})(globalThis);
