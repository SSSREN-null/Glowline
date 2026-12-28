// Big screen mode: cover colors fill the screen, with five ways to animate the words.
(function (g) {
const { clamp, wordProgress } = g.CORE;
const ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const shade = (c, k) => c.map((v) => Math.round(v * k));
const SERIF = 'Georgia, "Times New Roman", serif';

/** The cover (base64 BGRA, square) as a canvas plus two colors taken from it. */
function readCover(pixels) {
  const bytes = atob(pixels);
  const side = Math.round(Math.sqrt(bytes.length / 4));
  const image = g.ENGINE.canvas(side, side);
  const x = image.getContext('2d');
  const data = x.createImageData(side, side);
  const bins = new Map();
  for (let i = 0; i < side * side * 4; i += 4) {
    const c = [bytes.charCodeAt(i + 2), bytes.charCodeAt(i + 1), bytes.charCodeAt(i)];
    data.data.set([...c, 255], i);
    if (i % 64) continue;
    const key = c.map((v) => v >> 6).join();
    const bin = bins.get(key) || { sum: [0, 0, 0], n: 0, score: 0 };
    c.forEach((v, k) => { bin.sum[k] += v; });
    bin.n++;
    bin.score += 12 + Math.max(...c) - Math.min(...c); // colorful beats grey
    bins.set(key, bin);
  }
  x.putImageData(data, 0, 0);
  const best = [...bins.values()].sort((a, b) => b.score - a.score).map((b) => b.sum.map((v) => Math.round(v / b.n)));
  return { image, a: best[0], b: best[1] || shade(best[0], 0.5) };
}

class Big {
  constructor() {
    this.key = null;
    this.art = null;
    this.index = -1;
    this.changed = 0;
  }

  palette(input) {
    const pixels = input.song?.cover || input.song?.portrait?.pixels || null;
    if (pixels !== this.key) {
      this.key = pixels;
      this.art = pixels ? readCover(pixels) : null;
    }
    if (this.art) return this.art;
    const n = g.CORE.accent(input.settings) || 0xa855f7;
    const a = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return { image: null, a, b: [40, 50, 110] };
  }

  render(ctx, W, H, input, fade) {
    const s = input.settings;
    const t = performance.now() / 1000;
    const art = this.palette(input);
    const beat = s.beat && input.playing ? input.level : 0;
    const lines = input.lines;
    let i = lines.length - 1;
    while (i >= 0 && lines[i].ms > input.now) i--;
    if (i !== this.index) { this.index = i; this.changed = t; }
    const start = i < 0 ? 0 : lines[i].ms;
    const end = lines[i + 1] ? lines[i + 1].ms : start + 5000;
    const text = (i < 0 ? '' : lines[i].text) || '♪';
    const words = text.split(/\s+/).filter(Boolean);
    const progress = wordProgress(text, start, end, input.now);
    const active = Math.min(progress.filter((p) => p >= 1).length, words.length - 1);
    const f = {
      ctx, W, H, t, art, beat, words, progress, active, lines, i, s, input,
      u: Math.min(W / 16, H / 9), enter: ease((t - this.changed) / 0.45), face: g.DATA.FONTS[s.font],
    };
    ctx.save();
    ctx.globalAlpha = clamp(fade, 0, 1);
    this.backdrop(f);
    [this.spotlight, this.poster, this.vinyl, this.stream, this.aurora][s.bigStyle].call(this, f);
    this.badge(f);
    ctx.restore();
  }

  backdrop({ ctx, W, H, t, art, beat }) {
    ctx.fillStyle = rgba(shade(art.b, 0.22));
    ctx.fillRect(0, 0, W, H);
    const blob = (x, y, r, color, a) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, rgba(color, a));
      grad.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    };
    blob(W * (0.3 + 0.08 * Math.sin(t * 0.21)), H * 0.5, W * (0.55 + beat * 0.08), art.a, 0.75);
    blob(W * (0.85 + 0.06 * Math.cos(t * 0.17)), H * 0.25, W * 0.5, art.b, 0.6);
  }

  cover({ ctx, art }, x, y, size, round = size / 20) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = size / 8;
    ctx.shadowOffsetY = size / 20;
    ctx.fillStyle = rgba(art.a);
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, round);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    if (art.image) ctx.drawImage(art.image, x, y, size, size);
    ctx.restore();
  }

  /** Words wrapped into centered rows. `size(k)` and `look(k)` describe each word. */
  words(f, list, cx, cy, maxW, size, font, look) {
    const { ctx } = f;
    const rows = [];
    let row = { items: [], w: 0, h: 0 };
    list.forEach((word, k) => {
      let px = size(k);
      ctx.font = font(px);
      let w = ctx.measureText(word).width;
      if (w > maxW) { px *= maxW / w; w = maxW; }
      const gap = px * 0.26;
      if (row.items.length && row.w + gap + w > maxW) { rows.push(row); row = { items: [], w: 0, h: 0 }; }
      row.w += (row.items.length ? gap : 0) + w;
      row.h = Math.max(row.h, px * 1.15);
      row.items.push({ word, k, px, w, gap });
    });
    rows.push(row);
    let y = cy - rows.reduce((a, r) => a + r.h, 0) / 2;
    for (const r of rows) {
      let x = cx - r.w / 2;
      y += r.h;
      r.items.forEach((it, n) => {
        if (n) x += it.gap;
        const l = look(it.k);
        ctx.save();
        ctx.font = font(it.px);
        ctx.globalAlpha *= l.alpha ?? 1;
        ctx.fillStyle = l.color || '#fff';
        ctx.shadowColor = l.glow || 'rgba(0,0,0,.5)';
        ctx.shadowBlur = l.blur ?? it.px * 0.2;
        ctx.fillText(it.word, x, y - r.h * 0.22 + (l.dy || 0));
        ctx.restore();
        x += it.w;
      });
    }
  }

  // 1. The sung word grows out of the line, over the cover.
  spotlight(f) {
    const { W, H, u, words, progress, active, enter, beat } = f;
    const side = u * 3.2 * (1 + beat * 0.025);
    this.cover(f, (W - side) / 2, H * 0.47 - side / 2, side);
    this.words(f, words, W / 2, H * 0.5, W * 0.88,
      (k) => u * 0.42 * (k === active ? 1 + 1.3 * ease(progress[k] * 4) : 1),
      (px) => `italic 700 ${px}px ${SERIF}`,
      (k) => ({ color: k === active ? '#fff' : k < active ? '#ffc4cf' : '#fff', alpha: (k <= active ? 1 : 0.55) * enter }));
  }

  // 2. One huge word at a time, punching in.
  poster(f) {
    const { ctx, W, H, u, words, progress, active, face, art, s } = f;
    const pop = ease(progress[active] * 3.5);
    this.cover(f, u * 0.6, H - u * 2.6, u * 2);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate((active % 2 ? 1 : -1) * 0.03 * pop);
    ctx.scale(1.35 - 0.35 * pop, 1.35 - 0.35 * pop);
    this.words(f, [words[active].toUpperCase()], 0, 0, W * 0.82, () => u * 3.2,
      (px) => `900 ${px}px "${face}"`, () => ({ alpha: pop, glow: rgba(art.a), blur: u * 0.6 }));
    ctx.restore();
    this.words(f, words, W / 2, H * 0.82, W * 0.55, () => u * 0.32, (px) => `${s.weight} ${px}px "${face}"`,
      (k) => ({ alpha: k <= active ? 0.9 : 0.35 }));
  }

  // 3. A spinning record on the left, the lines on the right.
  vinyl(f) {
    const { ctx, W, H, u, t, art, words, active, face, lines, i, s, enter, input } = f;
    if (input.playing) this.angle = (this.angle || 0) + Math.min(0.05, t - (this.spun || t)) * 1.6;
    this.spun = t;
    const R = u * 2.9;
    ctx.save();
    ctx.translate(W * 0.27, H / 2);
    ctx.rotate(this.angle || 0);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0b0d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    for (let r = R * 0.52; r < R * 0.97; r += R * 0.045) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.cover(f, -R * 0.45, -R * 0.45, R * 0.9, R * 0.45);
    ctx.restore();
    const font = (px) => `${s.weight} ${px}px "${face}"`;
    const x = W * 0.71;
    const side = (n, y) => lines[n]?.text && this.words(f, lines[n].text.split(/\s+/), x, y, W * 0.48,
      () => u * 0.3, font, () => ({ alpha: 0.4 }));
    side(i - 1, H * 0.26);
    this.words(f, words, x, H / 2 + (1 - enter) * u, W * 0.48, () => u * 0.62, font,
      (k) => ({ alpha: (k <= active ? 1 : 0.4) * enter, color: k === active ? rgba(art.a.map((v) => 160 + v * 0.37 | 0)) : '#fff' }));
    side(i + 1, H * 0.76);
  }

  // 4. The whole text scrolls past beside the cover.
  stream(f) {
    const { ctx, W, H, u, lines, i, enter, active, progress, words, face, s } = f;
    this.cover(f, W * 0.08, H / 2 - u * 2.2, u * 4.4);
    ctx.save();
    ctx.beginPath();
    ctx.rect(W * 0.42, H * 0.12, W * 0.55, H * 0.76);
    ctx.clip();
    const font = (px) => `${s.weight} ${px}px "${face}"`;
    for (let d = -3; d <= 3; d++) {
      const line = d ? lines[i + d]?.text : null;
      if (d && !line) continue;
      const y = H / 2 + (d + 1 - enter) * u * 1.55;
      this.words(f, d ? line.split(/\s+/) : words, W * 0.695, y, W * 0.5, () => u * (d ? 0.34 : 0.5), font,
        (k) => ({ alpha: d ? 0.45 - Math.abs(d) * 0.1 : k < active || progress[k] > 0 ? 1 : 0.45 }));
    }
    ctx.restore();
  }

  // 5. Words float up in a glowing wave.
  aurora(f) {
    const { ctx, W, H, u, t, beat, words, active, progress, art, face, s } = f;
    for (let n = 0; n < 40; n++) {
      const x = ((n * 0.6180339 + t * 0.008 * (1 + (n % 3))) % 1) * W;
      const y = H - ((n * 0.7548776 + t * 0.025) % 1) * H;
      ctx.fillStyle = rgba([255, 255, 255], 0.12 + beat * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, u * 0.025 * (1 + (n % 4) / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    this.cover(f, W / 2 - u * 1.1, H * 0.12, u * 2.2, u * 1.1);
    this.words(f, words, W / 2, H * 0.62, W * 0.82, () => u * 0.85, (px) => `${s.weight} ${px}px "${face}"`, (k) => {
      const p = ease(progress[k] * 3);
      return {
        alpha: 0.2 + 0.8 * p, dy: (1 - p) * u * 0.5 + Math.sin(t * 3 - k * 0.8) * u * 0.07,
        glow: rgba(art.a.map((v) => Math.min(255, v + 90))), blur: k === active ? u * (0.5 + beat) : u * 0.15,
      };
    });
  }

  // The small "now playing" pill in the top right corner.
  badge(f) {
    const { ctx, W, u, input } = f;
    const song = input.song;
    if (!song?.title) return;
    ctx.font = `600 ${u * 0.2}px "Segoe UI", sans-serif`;
    const w = Math.min(u * 4.5, Math.max(ctx.measureText(song.title).width, ctx.measureText(song.artist).width) + u);
    const x = W - w - u * 0.4;
    const y = u * 0.4;
    ctx.fillStyle = 'rgba(10,12,30,.5)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, u * 0.7, u * 0.35);
    ctx.fill();
    this.cover(f, x + u * 0.1, y + u * 0.1, u * 0.5, u * 0.25);
    ctx.fillStyle = '#fff';
    ctx.fillText(song.title, x + u * 0.75, y + u * 0.3, w - u);
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.fillText(song.artist, x + u * 0.75, y + u * 0.56, w - u);
  }
}

g.BIG = { Big, NAMES: [['Spotlight', 'Reflektor'], ['Poster', 'Plakát'], ['Vinyl', 'Bakelit'], ['Stream', 'Folyam'], ['Aurora', 'Sarki fény']] };
})(globalThis);
