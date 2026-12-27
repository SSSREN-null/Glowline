// The 36 lyric styles (port of overlay.rs and materials.rs). Style 36 is Messages, see chat.js.
(function (g) {
const E = g.ENGINE;
const { WHITE, SHADOW, css, mix, rainbow, easeOut, leftOf, paint, draw, roundRect, spark, colored } = E;
const { clamp } = g.CORE;
const TAU = Math.PI * 2;

/** Draws a word through a transform centred on the word's middle, with a soft shadow copy. */
function transformed(ctx, s, y, alpha, color, apply) {
  const x = leftOf(s);
  const { width: w, height: h } = s.text;
  for (const [img, off, a] of [[colored(s.text, x, SHADOW), 3, 0.6], [null, 0, 1]]) {
    const bitmap = img || colored(s.text, x, color);
    ctx.save();
    ctx.globalAlpha *= clamp(alpha * a, 0, 1);
    ctx.translate(x + w / 2 + off, y + h / 2 + off);
    apply(ctx, bitmap, w, h);
    ctx.restore();
  }
}
const centred = (c, img, w, h) => c.drawImage(img, -w / 2, -h / 2);
/** Draws vertical strips, each shifted up or down. */
function columns(c, img, w, h, shift) {
  for (let j = 0; j < w; j += 2) c.drawImage(img, j, 0, 2, h, -w / 2 + j, -h / 2 + shift(j - w / 2), 2, h);
}

const tiny = E.canvas(1, 1);
function pixelated(ctx, s, y, alpha, color, block) {
  if (block < 1.5) return transformed(ctx, s, y, alpha, color, centred);
  transformed(ctx, s, y, alpha, color, (c, img, w, h) => {
    tiny.width = Math.max(1, Math.ceil(w / block));
    tiny.height = Math.max(1, Math.ceil(h / block));
    tiny.getContext('2d').drawImage(img, 0, 0, tiny.width, tiny.height);
    c.imageSmoothingEnabled = false;
    c.drawImage(tiny, -w / 2, -h / 2, tiny.width * block, tiny.height * block);
  });
}

// ---- Material styles 27..35: every pixel of the sung word gets its own color. ----
const alphaCache = new WeakMap();
function alphaOf(mask) {
  let a = alphaCache.get(mask);
  if (!a) {
    const d = mask.getContext('2d').getImageData(0, 0, mask.width, mask.height).data;
    a = new Uint8ClampedArray(mask.width * mask.height);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    alphaCache.set(mask, a);
  }
  return a;
}
const plate = E.canvas(1, 1);
function glint(ctx, x, y, r, col, a) {
  spark(ctx, x, y, r * 1.9, col, a);
  for (let j = -5; j <= 5; j++) {
    const d = j / 5;
    spark(ctx, x + r * d, y, 1.3 + r * 0.14, WHITE, a * (1 - Math.abs(d)));
    spark(ctx, x, y + r * d * 1.35, 1.3 + r * 0.14, WHITE, a * (1 - Math.abs(d)));
  }
}
function material(ctx, s, size, k, base, accent, clock, p, i) {
  const f = size;
  const u = Math.max(1, s.width);
  const pulse = Math.max(0, Math.sin(p * Math.PI));
  const col = [0x92c6ff, 0xffc040, 0x548bff, 0xa476ff, 0x26ecdc, accent, 0xff96c2, 0x75deff, 0xff5313][k - 27];
  if (p <= 0 || p >= 1) {
    draw(ctx, s, size, { y: base.y, alpha: base.alpha * (p <= 0 ? 0.49 : 1) }, mix(WHITE, col, p <= 0 ? 0.1 : 0.25));
    return;
  }
  const y = base.y - Math.floor(pulse * f * 0.06);
  const x = leftOf(s);
  const a = base.alpha * pulse;
  const edge = s.x + u * p;
  const t = clock * 1.4 + i;
  paint(ctx, s.shadow, x - s.pad + 1, y - s.pad + 2, base.alpha, Infinity, SHADOW);
  paint(ctx, s.glow, x - s.pad, y - s.pad, 1.65 * a, Infinity, col);
  const wave = (dx) => 0.96 - p * 0.8 + 0.045 * Math.sin(dx * 7 - t * 3) + 0.024 * Math.sin(dx * 13 + t);
  const { width: w, height: h } = s.text;
  const mask = alphaOf(s.text);
  plate.width = w;
  plate.height = h;
  const pc = plate.getContext('2d');
  const image = pc.createImageData(w, h);
  const out = image.data;
  const fade = Math.sqrt(pulse);
  for (let row = 0; row < h; row++) {
    const v = row / h;
    for (let j = 0; j < w; j++) {
      const idx = row * w + j;
      const cover = mask[idx];
      if (!cover) continue;
      const sx = x + j;
      const dx = (sx - s.x) / f;
      const d = (sx - edge) / f;
      const shine = Math.max(0, 1 - Math.abs(d + 0.35 * (v - 0.5)) * 3.5) ** 2;
      const above = row > 1 ? mask[idx - 2 * w] : 0;
      const rim = Math.max(0, cover - above) / 255;
      let color;
      if (k === 27) {
        const q = v + 0.062 * Math.sin(dx * 4 + t);
        const band = q < 0.51 ? mix(0x5d8cbb, WHITE, (q - 0.12) * 3) : mix(0x35518a, 0xe2f8ff, (q - 0.51) * 3.2);
        color = mix(band, WHITE, shine + rim * 0.9);
      } else if (k === 28) color = mix(mix(0xffefac, 0xeb8415, v), WHITE, shine + rim * 0.64);
      else if (k === 29) color = mix(0x75aeff, WHITE, (1 - v) * 0.84 + rim + shine);
      else if (k === 30) {
        const n = Math.sin(dx * 3.1 + t + 2 * Math.cos(v * 6 + t));
        const star = (j * 337 + row * 173 + j * row * 13) % 109 < 2;
        color = star ? WHITE : mix(mix(0x725aff, 0xef81ff, 0.5 + n * 0.5), 0xa6ecff, shine + rim * 0.85);
      } else if (k === 31) {
        const z = v - wave(dx);
        color = z < 0 ? mix(0xbce7ff, WHITE, rim) : mix(mix(0x38ffef, 0x0786fa, z * 1.35), WHITE, 1 - z * 32);
      } else if (k === 32) color = mix(d < 0 ? mix(accent, WHITE, 0.32) : 0xdfe8ff, WHITE, 1 - Math.abs(d) * 7);
      else if (k === 33) color = mix(mix(0xfff0f6, 0xf866aa, v), WHITE, shine + rim);
      else if (k === 34) {
        const face = Math.sin(Math.floor(dx * 4 + v * 2) * 1.7 + Math.floor(v * 5 - dx * 1.8) * 2.9 + t);
        color = mix(mix(0x60bcfd, 0xdafbff, face * 0.5 + 0.5), WHITE, rim + shine);
      } else {
        const z = Math.sin(dx * 5 + Math.sin(v * 9 + t * 2) * 1.6 + t) + Math.cos(v * 11 - dx * 3 + t);
        color = mix(mix(0xe22d08, 0xff8a0b, z * 0.55 + 0.4), 0xfff59e, Math.max(0, 1 - Math.abs(z) * 1.7) + rim);
      }
      const final = mix(WHITE, color, fade);
      const o = idx * 4;
      out[o] = final >> 16;
      out[o + 1] = (final >> 8) & 255;
      out[o + 2] = final & 255;
      out[o + 3] = cover;
    }
  }
  pc.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalAlpha *= clamp(base.alpha, 0, 1);
  ctx.drawImage(plate, x, y);
  ctx.restore();

  if (k === 29 || k === 31 || k === 32) {
    let last = 0;
    const n = k === 32 ? h : s.width;
    for (let j = 0; j < n; j += 2) {
      const z = j / f;
      let yy = 0;
      if (k === 29) yy = 0.11 + 0.065 * Math.sin(z * 13 + t * 7) + 0.04 * Math.sin(z * 51 - t * 11)
        + 0.025 * Math.sin(z * 113 + t * 4);
      else if (k === 31) yy = wave(z);
      yy *= h;
      if (j === 0) last = yy;
      for (let l = 0; l <= Math.floor(Math.abs(yy - last)); l += 2) {
        const xx = k === 32 ? edge : s.x + j;
        const sy = k === 32 ? y + j : y + last + Math.sign(yy - last) * l;
        spark(ctx, xx, sy, f * 0.1, col, 0.38 * a);
        spark(ctx, xx, sy, 2.1, WHITE, 0.9 * a);
      }
      last = yy;
    }
    if (k === 32) glint(ctx, edge, y + 0.14 * f, f * 0.22, accent, a);
    return;
  }
  for (let j = 0; j < (k === 33 ? 9 : 17); j++) {
    const seed = j * 2.399 + i;
    const life = (p * 0.94 + j * 0.381) % 1;
    const strength = a * Math.sin(life * Math.PI);
    const xx = s.x + ((seed * 0.618) % 1) * u;
    const yy = y + f * (0.55 + Math.sin(seed) * 0.43);
    if (k === 33) {
      const r = Math.max(2, f * 0.088);
      ctx.save();
      ctx.globalAlpha *= clamp(strength, 0, 1);
      ctx.fillStyle = css(j % 2 ? 0xff8ab8 : 0xffd5e4);
      ctx.beginPath();
      ctx.ellipse(xx + f * 0.21 * Math.sin(life * 5 + seed), y + f * (life * 1.58 - 0.22), r, r * 0.57,
        seed + life * 5, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (k === 28 || k === 35) {
      const cy = yy - life * f * 0.8;
      spark(ctx, xx, cy, f * 0.112, col, strength);
      spark(ctx, xx, cy, f * 0.048 + 0.9, 0xfff1b2, strength);
    } else if (j % 4 === 0) glint(ctx, xx, yy, f * 0.15, col, strength ** 2);
  }
  if (k === 27 || k === 28 || k === 34) glint(ctx, edge, y + f * 0.28, f * 0.19, col, a);
}

/** Draws a line that is being sung. line = layout, progress = 0..1 per word, base = {y, alpha}. */
function drawStyled(ctx, line, progress, style, base, accent, clock) {
  if (style === 36) return g.CHAT.sample(ctx, line, progress, base);
  const tint = (x) => (accent === 0 ? rainbow(x / 700 - clock * 0.12) : accent);
  const glow = accent === 0 ? rainbow(-clock * 0.12) : accent;
  const size = line.size;
  line.words.forEach((s, i) => {
    const p = progress[i] ?? 0;
    const started = p > 0;
    const active = started && p < 1;
    const pulse = active ? Math.sin(p * Math.PI) : 0;
    const f = size;
    const sung = active ? tint : WHITE;
    const dim = (a) => draw(ctx, s, size, { y: base.y, alpha: base.alpha * a }, WHITE);
    const x = leftOf(s);

    if (style >= 27) return material(ctx, s, size, style, base, glow, clock, p, i);
    if (style >= 22) {
      const width = Math.max(1, s.width);
      const left = s.x;
      const y = base.y - Math.round(pulse * f * 0.075);
      const look = { y, alpha: base.alpha * (0.5 + 0.5 * easeOut(p * 4)) };
      const edge = left + width * p;
      const ink = (px) => {
        const d = clamp((edge - px) / (0.4 * f), -1, 1);
        return mix(mix(WHITE, tint(px), pulse * (0.62 + 0.32 * d)), WHITE, (1 - Math.abs(d)) ** 2 * pulse);
      };
      if (!active) return draw(ctx, s, size, look, WHITE);
      const a = base.alpha * pulse;
      const cy = y + s.text.height * 0.53;
      const orbit = (front) => {
        for (const side of [-1, 1]) {
          for (let k = 14; k >= 0; k--) {
            const angle = p * TAU - k * 0.046;
            const depth = side * Math.sin(angle);
            if ((depth >= 0) !== front) continue;
            const dx = side * Math.cos(angle);
            const ox = left + width * 0.5 + dx * (width * 0.5 + f * 0.09);
            const oy = cy + f * (depth * 0.51 - dx * 0.17);
            const tail = 1 - k / 15;
            const r = f * (0.13 + depth * 0.035) * tail;
            spark(ctx, ox, oy, r * 2.2, tint(Math.round(ox)), a * tail);
            if (k === 0) spark(ctx, ox, oy, r, WHITE, a);
          }
        }
      };
      if (style === 24) orbit(false);
      if (style === 25) {
        for (const [sign, rgb] of [[-1, 0x22ecff], [1, 0xff368a]]) {
          const off = Math.round(f * 0.24 * pulse * (1 - p));
          paint(ctx, s.text, x + sign * off, y - (sign * off) / 2, a * 0.82, Infinity, rgb);
        }
      }
      if (style === 26) {
        const wave = (dx) => Math.sin(((dx + s.text.width / 2) * 5) / s.text.width - p * TAU);
        const color = (px) => mix(WHITE, mix(tint(px), 0x54ffdd, 0.45 + 0.4 * wave(px - left - width * 0.5)), pulse);
        return transformed(ctx, s, y, look.alpha, color,
          (c, img, w, h) => columns(c, img, w, h, (dx) => -wave(dx) * pulse * f * 0.14));
      }
      draw(ctx, s, size, look, ink, [glow, pulse * 0.92]);
      if (style === 24) orbit(true);
      if (style === 23) {
        const bottom = y + s.text.height * 0.95;
        for (let k = 29; k >= 0; k--) {
          const t = k / 30;
          const sx = edge - t * Math.min(f * 1.4, width * p);
          const sy = bottom + f * 0.09 * Math.sin(t * 5 - p * 6.28);
          spark(ctx, sx, sy, f * (0.14 - 0.1 * t), tint(Math.round(sx)), a * (1 - t));
          if (k === 0) spark(ctx, sx, sy, f * 0.12, WHITE, a);
          if (k % 4 === 1) spark(ctx, sx, sy - t * f * (0.25 + 0.16 * (k % 3)), f * 0.065, WHITE, a * (1 - t));
        }
      }
      return;
    }

    switch (style) {
      case 1: { // Drop
        if (!started) return;
        const d = easeOut(p * 2.5);
        draw(ctx, s, size, { y: base.y - (1 - d) * size * 0.6, alpha: base.alpha * d }, sung);
        return;
      }
      case 2: { // Neon
        if (!started) {
          draw(ctx, s, size, { y: base.y, alpha: base.alpha * 0.55 }, (px) => mix(tint(px), SHADOW, 0.45));
          return;
        }
        const flicker = p < 0.25 && Math.floor(p * 40) % 2 === 1 ? 0.35 : 1;
        draw(ctx, s, size, base, (px) => mix(tint(px), WHITE, 0.75), [glow, 1.8 * flicker]);
        return;
      }
      case 3: { // Typewriter
        const n = Math.ceil(s.letters.length * p * 1.3);
        const edge = s.letters[Math.min(n, s.letters.length) - 1];
        if (edge !== undefined) draw(ctx, s, size, base, sung, null, s.x + edge);
        return;
      }
      case 4: // Wave
        draw(ctx, s, size, { y: base.y - pulse * size * 0.28, alpha: base.alpha }, started ? tint : WHITE,
          [glow, pulse]);
        return;
      case 6: { // Code
        const code = accent === 0 ? 0x6ee7a0 : accent;
        const n = Math.ceil(s.letters.length * p * 1.3);
        const edge = s.letters[Math.min(n, s.letters.length) - 1];
        if (edge === undefined) return;
        draw(ctx, s, size, base, mix(code, WHITE, active ? 0.2 : 0.7), null, s.x + edge);
        if (active && (clock * 2.5) % 1 < 0.6) {
          roundRect(ctx, s.x + edge + 2, base.y + size / 8, (size * 2) / 5, size, 2, base.alpha, code);
        }
        return;
      }
      case 7: { // Stardust
        draw(ctx, s, size, { y: base.y, alpha: base.alpha * (0.3 + 0.7 * easeOut(p * 3)) },
          active ? (px) => mix(tint(px), WHITE, 0.6) : WHITE, [glow, pulse]);
        if (!active) return;
        for (let k = 0; k < 16; k++) {
          const a = k * 2.399 + s.x;
          const reach = easeOut(p) * (0.5 + (k % 5) * 0.16);
          const cx = s.x + s.width * (0.5 + Math.cos(a) * reach * 0.75);
          const cy = base.y + size * (0.65 + Math.sin(a) * reach * 0.9);
          spark(ctx, cx, cy, size * (0.05 + (k % 3) * 0.03), mix(tint(Math.round(cx)), WHITE, 0.4),
            pulse * base.alpha * 1.3);
        }
        return;
      }
      case 8: { // Reel
        if (!started) return;
        const t = easeOut(p * 2.2);
        const off = (1 - t) * size * 0.9 - Math.sin(t * Math.PI) * size * 0.14;
        if (t < 0.98) {
          for (let ghost = 1; ghost < 4; ghost++) {
            draw(ctx, s, size, { y: base.y - off * (1 + ghost * 0.35), alpha: base.alpha * (1 - t) * (0.5 / ghost) },
              tint);
          }
        }
        draw(ctx, s, size, { y: base.y - off, alpha: base.alpha * (0.3 + 0.7 * t) }, sung);
        return;
      }
      case 9: { // Glitch
        if (!started) return dim(0.3);
        if (active) {
          const step = Math.floor(clock * 18);
          const jump = (((((step * 7919 + s.x) % 7) + 7) % 7) - 3) * Math.floor(size / 60);
          const split = Math.max(2, Math.floor(size * 0.09 * (1 - p)));
          paint(ctx, s.text, x - split + jump, base.y, 0.85 * base.alpha, Infinity, 0xff2d6b);
          paint(ctx, s.text, x + split + jump, base.y, 0.85 * base.alpha, Infinity, 0x22e5ff);
        }
        draw(ctx, s, size, base, WHITE);
        return;
      }
      case 10: { // Fire
        if (!started) return dim(0.3);
        const flicker = 1 + 0.25 * Math.sin(clock * 17 + s.x);
        const color = active
          ? (px) => mix(0xffd24a, 0xff5a1f, (Math.sin(px / 37 + clock * 6) + 1) / 2) : 0xffe9c4;
        draw(ctx, s, size, base, color, [0xff4d00, 1.6 * (active ? 1 : 0.35) * flicker]);
        if (!active) return;
        for (let k = 0; k < 14; k++) {
          const life = (clock * (0.9 + (k % 4) * 0.2) + k * 0.137) % 1;
          const cx = s.x + s.width * ((k * 0.618) % 1) + Math.sin(life * 6 + k) * size * 0.1;
          spark(ctx, cx, base.y + size * (0.7 - life * 1.1), size * 0.07 * (1 - life) + 1,
            mix(0xffe08a, 0xff3d00, life), (1 - life) * base.alpha);
        }
        return;
      }
      case 11: { // Slide
        if (!started) return;
        const t = easeOut(p * 2.5);
        const sx = x + (i % 2 === 0 ? -1 : 1) * (1 - t) * size * 1.6;
        paint(ctx, s.shadow, sx - s.pad + size / 30, base.y - s.pad + size / 18, 0.9 * base.alpha * t, Infinity, SHADOW);
        paint(ctx, s.text, sx, base.y, base.alpha * t, Infinity, sung);
        if (active) {
          const w = s.width * easeOut(p * 1.4);
          roundRect(ctx, s.x, base.y + (size * 5) / 4, w, Math.max(3, size / 12), 3, base.alpha,
            E.gradientX(ctx, s.x, s.width, tint));
        }
        return;
      }
      default:
    }
    if (style >= 12 && style <= 21) {
      if (!started) return dim(0.28);
      const t = easeOut(p * 2.2);
      const big = size;
      if (style === 12) {
        const zoom = 1 + (1 - t) * 1.4;
        transformed(ctx, s, base.y, base.alpha * (0.2 + 0.8 * t), sung,
          (c, img, w, h) => { c.scale(zoom, zoom); centred(c, img, w, h); });
      } else if (style === 13) {
        const zoom = 0.3 + 0.7 * t;
        transformed(ctx, s, base.y, base.alpha * t, sung,
          (c, img, w, h) => { c.rotate((1 - t) * 2.6); c.scale(zoom, zoom); centred(c, img, w, h); });
      } else if (style === 14) {
        const height = big * (active ? 0.13 : 0.035);
        const phase = clock * 8 - (s.x / big) * 2;
        transformed(ctx, s, base.y, base.alpha, sung,
          (c, img, w, h) => columns(c, img, w, h, (dx) => -Math.sin((dx / big) * 4 - phase) * height));
      } else if (style === 15) {
        draw(ctx, s, size, base, sung, [glow, pulse * 0.7]);
        const bitmap = colored(s.text, x, tint);
        const tall = s.text.height;
        ctx.save();
        ctx.globalAlpha *= clamp(base.alpha * 0.3 * t, 0, 1);
        for (let row = 0; row < tall * 0.6; row += 2) {
          const src = tall * 0.9 - row * 1.3;
          if (src < 0) break;
          ctx.drawImage(bitmap, 0, src, s.text.width, 2, x - Math.sin(row * 0.4 - clock * 6) * big * 0.03,
            base.y + tall * 0.82 + row, s.text.width, 2);
        }
        ctx.restore();
      } else if (style === 16) {
        pixelated(ctx, s, base.y, base.alpha, sung, 1 + (1 - easeOut(p * 1.6)) * big * 0.2);
      } else if (style === 17) {
        const off = (1 - t) * big * 1.3;
        const strip = Math.round(Math.max(3, big / 6));
        transformed(ctx, s, base.y, base.alpha * (0.3 + 0.7 * t), sung, (c, img, w, h) => {
          for (let r = 0, n = 0; r < h; r += strip, n++) {
            c.drawImage(img, 0, r, w, strip, -w / 2 + (n % 2 ? off : -off), -h / 2 + r, w, strip);
          }
        });
      } else if (style === 18) {
        const wobble = active ? Math.sin(p * 18) * (1 - p) * 0.45 : 0;
        const bottom = size * 0.65;
        transformed(ctx, s, base.y, base.alpha, sung, (c, img, w, h) => {
          c.translate(0, bottom);
          c.scale(1 + wobble, 1 - wobble);
          c.translate(0, -bottom);
          centred(c, img, w, h);
        });
      } else if (style === 19) {
        const depth = Math.floor(big * 0.14 * t);
        const lift = pulse * big * 0.12;
        for (let d = depth; d >= 1; d--) {
          paint(ctx, s.text, x + d, base.y + d - lift, base.alpha, Infinity, mix(glow, SHADOW, 0.25 + (0.6 * d) / depth));
        }
        paint(ctx, s.text, x, base.y - lift, base.alpha, Infinity, WHITE);
      } else if (style === 20) {
        const wide = (s.width + size / 4) * easeOut(p * 1.3);
        const left = s.x - size / 8;
        roundRect(ctx, left, base.y + size / 8, wide, (size * 11) / 10, big * 0.12, base.alpha * 0.95,
          E.gradientX(ctx, left, Math.max(1, wide), tint));
        draw(ctx, s, size, base, WHITE);
        paint(ctx, s.text, x, base.y, base.alpha, left + wide, SHADOW);
      } else {
        const float = active ? Math.sin(p * 6) * big * 0.06 : 0;
        draw(ctx, s, size, { y: base.y - float, alpha: base.alpha * (0.3 + 0.7 * t) }, sung);
        if (!active) return;
        for (let k = 0; k < 9; k++) {
          const life = (clock * (0.5 + (k % 3) * 0.2) + k * 0.29) % 1;
          const cx = s.x + s.width * ((k * 0.618) % 1) + Math.sin(life * 9 + k) * big * 0.08;
          const cy = base.y + big * (1.2 - life * 1.5);
          const r = big * (0.07 + (k % 4) * 0.03);
          const fade = Math.sin(life * Math.PI) * base.alpha;
          ctx.save();
          ctx.globalAlpha *= clamp(fade, 0, 1);
          ctx.strokeStyle = ctx.shadowColor = css(mix(tint(Math.round(cx)), WHITE, 0.45));
          ctx.shadowBlur = 4;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, TAU);
          ctx.stroke();
          ctx.restore();
          spark(ctx, cx - r * 0.35, cy - r * 0.35, r * 0.35, WHITE, fade);
        }
      }
      return;
    }
    // 0: Karaoke
    const lit = easeOut(p * 3);
    draw(ctx, s, size, { y: base.y + (1 - lit) * size * 0.07, alpha: base.alpha * (0.32 + 0.68 * lit) }, sung);
  });
}

g.STYLE = { drawStyled };
})(globalThis);
