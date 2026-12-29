// Pure logic shared by the main process, the windows and the tests (port of the v25 Rust code).
(function (g) {
const COLORS = [
  ['Narancs', 'Orange', 0xffb84d], ['Rózsaszín', 'Pink', 0xff4fb0], ['Türkiz', 'Teal', 0x3cdce6],
  ['Zöld', 'Green', 0x5ae66e], ['Lila', 'Purple', 0xa855f7], ['Piros', 'Red', 0xff5050], ['Szivárvány', 'Rainbow', 0],
];
const DEFAULTS = {
  english: true, favorites: 0n, motion: 1, themed: false, align: 1, style: 0, color: 4, place: 2, size: 56,
  shift: 0, showNext: true, beat: true, eco: false, font: 0, background: false, weight: 700, opacity: 100,
  custom: 0xa855f7, icon: 2, big: false, bigStyle: 0, bigFavorites: 0, displayId: 0, coverOnly: true,
};
// Same order as the v25 settings.txt, so old preferences load unchanged.
const ORDER = ['style', 'color', 'place', 'size', 'shift', 'showNext', 'font', 'background', 'weight', 'opacity',
  'custom', 'icon', 'beat', 'eco', 'english', 'favorites', 'motion', 'themed', 'align', 'big', 'bigStyle', 'bigFavorites', 'displayId', 'coverOnly'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function parseSettings(text) {
  const s = { ...DEFAULTS };
  const v = String(text).split(/\s+/).filter((x) => /^-?\d+$/.test(x));
  if (v.length < 6) return s;
  ORDER.forEach((key, i) => {
    if (i >= v.length) return;
    if (key === 'favorites') s[key] = BigInt(v[i]) & ((1n << 37n) - 1n);
    else s[key] = typeof DEFAULTS[key] === 'boolean' ? v[i] !== '0' : Number(v[i]);
  });
  s.style = clamp(s.style, 0, 36);
  s.color = clamp(s.color, 0, COLORS.length);
  s.place = clamp(s.place, 0, 2);
  s.size = clamp(s.size, 24, 120);
  s.shift = clamp(s.shift, -10000, 10000);
  s.font = clamp(s.font, 0, 15);
  s.weight = clamp(Math.round(s.weight / 100) * 100, 400, 900);
  s.bigFavorites &= (1 << 21) - 1;
  if (!Number.isSafeInteger(s.displayId)) s.displayId = 0;
  s.opacity = clamp(s.opacity, 20, 100);
  s.custom &= 0xffffff;
  s.icon = clamp(s.icon, 0, 5);
  s.motion = clamp(s.motion, 0, 2);
  s.align = clamp(s.align, 0, 2);
  s.bigStyle = clamp(s.bigStyle, 0, 20);
  return s;
}
const serializeSettings = (s) =>
  ORDER.map((k) => (typeof s[k] === 'boolean' ? Number(s[k]) : String(s[k]))).join(' ');
const accent = (s) => (s.color < COLORS.length ? COLORS[s.color][2] : s.custom);

/** Reads a timed .lrc text. */
function parseLrc(src) {
  let lines = [];
  let offset = 0;
  let bytes = 0;
  for (const raw of String(src).replace(/^\ufeff/, '').split(/\r?\n/)) {
    let rest = raw.trim();
    const times = [];
    let m;
    while ((m = /^\[([^\]]*)\]/.exec(rest))) {
      const tag = m[1];
      if (tag.startsWith('offset:')) {
        offset = clamp(parseInt(tag.slice(7), 10) || 0, -60000, 60000);
        break;
      }
      const t = /^(\d+):(\d+(?:\.\d*)?)$/.exec(tag);
      if (!t || Number(t[1]) > 1440 || Number(t[2]) >= 60) break;
      times.push(Number(t[1]) * 60000 + Math.round(Number(t[2]) * 1000));
      rest = rest.slice(m[0].length).trimStart();
    }
    // Enhanced LRC stores absolute word onsets inside the timed line.
    // Keep clean text for every renderer, even for partially tagged lines.
    const marks = [...rest.matchAll(/<(\d{1,4}):([0-5]?\d(?:\.\d{1,3})?)>/g)];
    let text = rest.trim(), onsets;
    if (marks.length && times.length) {
      const parts = marks.map((m, i) => rest.slice(m.index + m[0].length, marks[i + 1]?.index).trim());
      const prefix = rest.slice(0, marks[0].index).trim();
      const tokens = [], starts = [];
      if (prefix) { tokens.push(prefix); starts.push(0); }
      parts.forEach((part, i) => {
        if (!part) return;
        tokens.push(part);
        starts.push(Number(marks[i][1]) * 60000 + Math.round(Number(marks[i][2]) * 1000) - times[0]);
      });
      text = tokens.join(' ');
      if (tokens.length > 1 && tokens.every(t => !/\s/.test(t)) &&
          starts.every((v, i) => i ? v > starts[i - 1] : v === 0)) onsets = starts;
    }
    if ([...text].length > 512) continue;
    for (const ms of times) {
      bytes += text.length;
      if (lines.length >= 12000 || bytes > 2000000) return [];
      lines.push(onsets ? { ms, text, onsets } : { ms, text });
    }
  }
  lines = lines.map((l) => ({ ...l, ms: Math.max(0, l.ms - offset) })).sort((a, b) => a.ms - b.ms);
  lines = lines.filter((l, i) => !i || l.ms !== lines[i - 1].ms || l.text !== lines[i - 1].text);
  return lines.every((l) => !l.text) ? [] : lines;
}

/** First search result with timed lyrics whose length is within 4 s of the song. */
function bestMatch(results, seconds) {
  const hit = (results || []).find((r) => r.syncedLyrics && (seconds <= 0 || Math.abs(r.duration - seconds) < 4));
  return hit ? hit.syncedLyrics : null;
}

// Find the last timestamp at or before playback, including after a seek.
function cueEnd(lines, index, end) {
  const start = lines[index]?.ms ?? 0;
  return lines[index + 1]?.ms ?? (end > start ? end : start + 5000);
}

function lineAt(lines, now) {
  let lo = 0, hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (lines[mid].ms <= now) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

function lyricAt(lines, now, end) {
  const line = lineAt(lines, now);
  if (line < 0) return { line, word: 0 };
  const { text, ms } = lines[line];
  const { offsets, lengths } = wordTiming(text, ms, cueEnd(lines, line, end));
  let left = 0, right = Math.max(0, lengths.length - 1);
  while (left < right) {
    const mid = (left + right) >>> 1;
    if ((now - ms - offsets[mid]) / lengths[mid] < 1) right = mid;
    else left = mid + 1;
  }
  return { line, word: left };
}

// The render clock revisits one phrase many times. Keep precisely one timing
// table and invalidate it on text or boundary edits, including live LRC edits.
let lastTiming;
function wordTiming(text, start, next) {
  if (lastTiming && lastTiming.text === text && lastTiming.start === start && lastTiming.next === next)
    return lastTiming;
  const weights = text.split(/\s+/).filter(Boolean).map((w) => [...w].length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(1, Math.min(next - start, weights.length * 800)) * 0.9;
  let before = 0;
  const offsets = [], lengths = [];
  for (const w of weights) {
    const len = (span * w) / total;
    offsets.push(before);
    lengths.push(len);
    before += len;
  }
  lastTiming = { text, start, next, offsets, lengths };
  return lastTiming;
}

function wordProgress(text, start, next, now) {
  const { offsets, lengths } = wordTiming(text, start, next);
  return lengths.map((len, i) => clamp((now - start - offsets[i]) / len, 0, 1));
}

// Spread small corrections over a second so a word never animates backwards.
function syncClock(predicted, reported, continuous) {
  const delta = reported - predicted;
  return continuous && Math.abs(delta) < 650 ? [predicted, Math.trunc(delta / 3)] : [reported, 0];
}

// Both sides of a line boundary use the same half-step, even on a seek.
function displacement(now, start, end, before, after) {
  const span = Math.max(1, end - start);
  const half = (other) => Math.min(205, span * 0.44, Math.max(1, other) * 0.44);
  const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  const enter = before > 0 ? 1 - smooth(0.5 + (0.5 * (now - start)) / half(before)) : 0;
  const leave = after > 0 ? smooth(0.5 - (0.5 * (end - now)) / half(after)) : 0;
  return enter - leave;
}

function gallery(filter, favorites) {
  const sets = [null, [0, 3, 5, 6, 15, 20, 22, 36], [1, 4, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19, 21, 25, 26],
    [2, 7, 10, 23, 24, 27, 28, 29, 30, 31, 32, 33, 34, 35]];
  return [...Array(37).keys()].filter((i) =>
    filter === 4 ? (favorites >> BigInt(i)) & 1n : !sets[filter] || sets[filter].includes(i));
}

// A 96px portrait has no base64 padding, a 256px BGRA cover has two '='.
// The menu and the full-screen renderer sample the same session art.
 // Rank by area first. Downweight dark framing and small white logos so
 // a tiny saturated mark cannot recolor an otherwise uniform sleeve.
function albumPalette(rgba, size) {
  const bins = new Map();
  const step = size >= 128 ? 2 : 1;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const i = (y * size + x) * 4;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      if (!rgba[i + 3]) continue;
      const peak = Math.max(r, g, b), chroma = peak - Math.min(r, g, b);
      const border = Math.min(x, y, size - x - 1, size - y - 1) < size * .14;
      const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      const bin = bins.get(key) || [0, 0, 0, 0, 0];
      const neutral = peak < 26 || (peak > 232 && chroma < 18);
      bin[0] += r; bin[1] += g; bin[2] += b; bin[3]++;
      bin[4] += neutral ? (border ? .08 : .55) : 1 + chroma / 510;
      bins.set(key, bin);
    }
  }
  const colors = [];
  for (const [r, g, b, count] of [...bins.values()].sort((a, b) => b[4] - a[4])) {
    const color = [r, g, b].map(v => Math.round(v / count));
    if (colors.every(c => c.reduce((sum, v, k) => sum + Math.abs(v - color[k]), 0) > 70)) colors.push(color);
    if (colors.length === 3) break;
  }
  if (!colors.length) colors.push([24, 24, 32]);
  while (colors.length < 3) colors.push(colors[0].map(v =>
    Math.round(colors.length === 1 ? v * .55 : v + (255 - v) * .3)));
  return colors;
}

function artSide(pixels) {
  if (typeof pixels !== 'string') return 0;
  if (pixels.length === 49152 && !/[^A-Za-z0-9+/]/.test(pixels)) return 96;
  if (pixels.length === 349528 && pixels.endsWith('==') && !/[^A-Za-z0-9+/]/.test(pixels.slice(0, -2))) return 256;
  return 0;
}

// Keep a fast cue readable when an entrance would consume most of its time.
function fastCue(lines, index, singleWord, end) {
  const line = lines[index];
  if (!line) return false;
  const ms = cueEnd(lines, index, end) - line.ms;
  const count = line.text.trim().split(/\s+/).length;
  return ms < 500 || (singleWord && Math.min(ms, count * 800) * .9 / count < 270);
}

// Plan once per timed line. Keep short cues intact and balance long ones
// against the available singing time, preferring punctuation near each cut.
// Offsets always refer to the original tokens, including after a backward seek.
function phrasePages(words, duration) {
  const starts = [0];
  const count = words.length;
  if (count < 2) return starts;
  const offsets = [0];
  for (const word of words) offsets.push(offsets[offsets.length - 1] + [...word].length + 2);
  const total = offsets[count];
  if (total <= 176 && count <= 24) return starts;
  const pages = Math.min(count, Math.max(1, Math.floor(duration / 600)),
    Math.max(Math.ceil(total / 104), Math.ceil(count / 16)));
  let start = 0;
  for (let remaining = pages; remaining > 1; remaining--) {
    const target = (total - offsets[start]) / remaining;
    let best = start + 1, score = Infinity;
    for (let end = best; end <= count - remaining + 1; end++) {
      const length = offsets[end] - offsets[start];
      const pause = /[,.!?;:…。，！？]$/u.test(words[end - 1]);
      const distance = Math.abs(length - target) - (pause ? target * .16 : 0);
      if (distance < score) { best = end; score = distance; }
      if (length > target * 1.2) break;
    }
    starts.push(best);
    start = best;
  }
  return starts;
}

// Page boundaries depend only on the line, so a seek always shows the same
// words. Do not cut inside a word or a joined emoji. Keep the work bounded.
function bubblePage(words, word) {
  const end = Math.min(words.length, Math.max(0, word + 1));
  let start = 0, used = 0;
  for (let i = 0; i < end; i++) {
    const length = Math.min(words[i].length, 80);
    if (i > start && (used + length + 1 > 80 || i - start >= 16)) {
      start = i;
      used = 0;
    }
    used += length + (i > start ? 1 : 0);
  }
  return { start, end };
}

function typingStart(lines, line) {
  const next = lines[line + 1];
  if (!next?.text.trim()) return Infinity;
  const gap = next.ms - (lines[line]?.ms ?? 0);
  return gap >= 900 ? next.ms - Math.min(1150, gap * .35) : Infinity;
}

function bubbleTyping(lines, line, now, playing) {
  return playing && now >= typingStart(lines, line) && now < lines[line + 1].ms;
}

// Wake at the next visible change. The caller also caps the sleep for the
// progress rail and re-anchors immediately when an IPC snapshot arrives.
// Do not stretch a phrase over an instrumental break. Estimate pace from
// nearby timed lines only if the current gap is unusually long.
let recentCue;
function screenOffsets(lines, line, end) {
  const cue = lines[line], stop = cueEnd(lines, line, end);
  if (recentCue?.cue === cue && recentCue.stop === stop && recentCue.text === cue.text)
    return recentCue.offsets;
  const exact = cue.onsets;
  if (exact?.length && cue.ms + exact[exact.length - 1] < stop) return exact;
  const count = cue.text.trim().split(/\s+/).length;
  let until = stop;
  if (stop - cue.ms > count * 550 && count > 1) {
    const pace = [];
    for (let i = Math.max(0, line - 3); i <= Math.min(lines.length - 2, line + 3); i++) {
      if (i === line) continue;
      const n = lines[i].text.trim().split(/\s+/).length;
      const perWord = (lines[i + 1].ms - lines[i].ms) / n;
      if (n >= 2 && perWord >= 90 && perWord <= 800) pace.push(perWord);
    }
    if (pace.length >= 2) {
      pace.sort((a,b) => a - b);
      const typical = pace[Math.floor(pace.length / 2)];
      if (stop - cue.ms > count * typical * 1.65)
        until = cue.ms + count * Math.max(220, typical * 1.15);
    }
  }
  const { offsets } = wordTiming(cue.text, cue.ms, until);
  recentCue = { cue, stop, text: cue.text, offsets };
  return offsets;
}

function screenCue(lines, now, end, chat, playing) {
  const line = lineAt(lines, now);
  let word = 0, wordMs = 0;
  let wake = lines[line + 1]?.ms ?? (end > now ? end : Infinity);
  if (line >= 0) {
    const { ms } = lines[line];
    const offsets = screenOffsets(lines, line, end);
    let hi = offsets.length;
    while (word + 1 < hi) {
      const mid = (word + hi) >>> 1;
      if (ms + offsets[mid] <= now) word = mid;
      else hi = mid;
    }
    if (word + 1 < offsets.length) wake = Math.min(wake, ms + offsets[word + 1]);
    wordMs = Math.max(1, Math.min(900, wake - ms - (offsets[word] ?? 0)));
  }
  const dots = chat && playing ? typingStart(lines, line) : Infinity;
  if (dots > now) wake = Math.min(wake, dots);
  return { line, word, wordMs, typing: dots <= now, delay: Math.max(1, wake - now) };
}

// One clock for the menu, both overlays and the main process. Reconcile
// small backward sample corrections gradually; real seeks still jump.
function playbackPosition(state, at) {
  const dt = state.playing ? Math.max(0, at - state.updatedAt) : 0;
  const rate = state.playbackRate ?? 1;
  const adjustment = (state.correction ?? 0) * Math.min(dt / 1000, 1);
  const position = Math.max(0, (state.screenPosition ?? state.position) + dt * rate + adjustment);
  return state.duration > 0 ? Math.min(position, state.duration) : position;
}

function clockAnchor(state, measured, at, continuous, rate, duration) {
  const next = clamp(measured, 0, duration > 0 ? duration : Infinity);
  const expected = playbackPosition(state, at);
  const back = expected - next;
  if (continuous && state.playbackRate === rate && back > 0 && back <= 150)
    return { position: Math.min(expected, duration > 0 ? duration : Infinity),
      correction: -Math.min(back, rate * 500) };
  return { position: next, correction: 0 };
}

// Windowed karaoke uses the same onset table as the full-screen styles.
function cueProgress(lines, line, now, end) {
  if (line < 0 || !lines[line]) return [];
  const cue = lines[line], stop = cueEnd(lines, line, end);
  const offsets = screenOffsets(lines, line, end);
  return offsets.map((offset, i) => {
    const until = offsets[i + 1] ?? Math.min(stop - cue.ms, offset + 900);
    return clamp((now - cue.ms - offset) / Math.max(1, until - offset), 0, 1);
  });
}

function isBigScreen(state) {
  return Boolean(state.settings.big && (state.lines.length ||
    (state.settings.coverOnly && state.song?.title && !state.captionOnly)));
}

// Electron display IDs are stable while connected, including signed IDs.
function chooseDisplay(displays, primary, id) {
  return id === 0 ? primary : displays.find(display => display.id === id) || primary;
}

function overlayBounds(display, settings, big, hasLyrics) {
  const area = big ? display.bounds : display.workArea;
  const k = display.scaleFactor || 1;
  let { x, width } = area;
  let height;
  if (big) height = area.height;
  else if (settings.style === 36 && hasLyrics) {
    width = Math.min(width, Math.round(clamp(settings.size * 17, 460, 1320) / k));
    x += Math.round((area.width - width) * settings.align / 2);
    height = Math.round(settings.size * 8 / k);
  } else height = Math.round(settings.size * 9 / 2 / k);
  height = clamp(height, 1, area.height);
  const y = big ? area.y : area.y + Math.round((area.height - height) * settings.place / 2);
  return { x, y, width, height };
}

function styleMatches(query, labels) {
  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const haystack = fold(labels.join(' '));
  return fold(query).trim().split(/\s+/).every(term => haystack.includes(term));
}

const api = { playbackPosition, clockAnchor, cueProgress, isBigScreen, chooseDisplay, overlayBounds, styleMatches, albumPalette, screenCue, cueEnd, phrasePages, bubblePage, bubbleTyping, fastCue, artSide, COLORS, DEFAULTS, clamp, parseSettings, serializeSettings, accent, parseLrc, bestMatch,
  wordProgress, lyricAt, syncClock, displacement, gallery };
if (typeof module !== 'undefined') module.exports = api; else g.CORE = api;
})(globalThis);
