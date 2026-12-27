// The settings window: live preview, player card, style gallery and every option.
const $ = (sel) => document.querySelector(sel);
const { COLORS, accent, gallery } = CORE;
let state = null;
let filter = 0;
let shown = '';
const tr = (en, hu) => (state.settings.english ? en : hu);
const word = (hu) => (state.settings.english ? DATA.EN[hu] ?? hu : hu);
const styleName = (i) => word(DATA.STYLES[i]);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const set = (patch) => {
  Object.assign(state.settings, patch);
  glow.change(patch);
  render();
};
const toggleFavorite = (i) => set({ favorites: state.settings.favorites ^ (1n << BigInt(i)) });
const isFavorite = (i) => Boolean((state.settings.favorites >> BigInt(i)) & 1n);
function step(dir) {
  const ids = gallery(filter, state.settings.favorites);
  if (!ids.length) return;
  const at = ids.indexOf(state.settings.style);
  const next = at < 0 ? (dir > 0 ? 0 : ids.length - 1) : (at + dir + ids.length) % ids.length;
  set({ style: ids[next] });
}

const button = (label, onclick, on = false, extra = '') =>
  el('button', { textContent: label, onclick, className: `${extra} ${on ? 'on' : ''}` });
function slider(label, value, min, max, stepBy, key, format = (v) => v) {
  const out = el('span', { textContent: format(value) });
  const input = el('input', { type: 'range', min, max, step: stepBy, value });
  input.oninput = () => {
    out.textContent = format(Number(input.value));
    state.settings[key] = Number(input.value);
    glow.change({ [key]: Number(input.value) });
  };
  return el('div', {}, el('label', {}, label, out), input);
}
const check = (label, value, onchange) =>
  el('label', {}, label, el('input', { type: 'checkbox', checked: value, onchange }));
const toggle = (label, key) => check(label, state.settings[key], () => set({ [key]: !state.settings[key] }));
const choices = (names, key) =>
  el('div', { className: 'row' }, ...names.map((n, i) => button(n, () => set({ [key]: i }), state.settings[key] === i)));
const heading = (text) => el('h2', { textContent: text });

function renderPanel() {
  const s = state.settings;
  const font = el('select', { onchange: (e) => set({ font: Number(e.target.value) }) },
    ...DATA.FONTS.map((name, i) => el('option', { value: i, textContent: name, selected: i === s.font })));
  const custom = el('input', { type: 'color', value: hex(accent(s) || s.custom),
    onchange: (e) => set({ custom: parseInt(e.target.value.slice(1), 16), color: COLORS.length }) });
  const swatches = COLORS.map(([hu, en, c], i) => {
    const b = button('', () => set({ color: i }), s.color === i, 'swatch');
    b.title = tr(en, hu);
    b.style.background = c ? hex(c) : 'conic-gradient(#ff5f6d,#ffc24b,#6ee7a0,#45d4ff,#9b8cff,#ff6fd8,#ff5f6d)';
    return b;
  });
  const icons = [0, 1, 2, 3, 4, 5].map((i) => {
    const b = button('', () => set({ icon: i }), s.icon === i, 'icon');
    b.append(el('img', { src: `../../assets/icons/${i}.ico`, alt: `icon ${i + 1}` }));
    return b;
  });
  $('#panel').replaceChildren(
    heading(tr('Lyrics', 'Felirat')),
    check(tr('Lyrics on the desktop', 'Felirat az asztalon'), !state.hidden, () => glow.toggleHidden()),
    toggle(s.style === 36 ? tr('Message history', 'Korábbi üzenetek') : tr('Previous and next line', 'Előző és következő sor'), 'showNext'),
    toggle(tr('Dark background', 'Sötét háttér a szöveg mögött'), 'background'),
    toggle(tr('Light pulse on the beat', 'Zene ritmusára reagáló fény'), 'beat'),
    toggle(tr('Eco mode · about 30 FPS', 'Takarékos mód · kb. 30 FPS'), 'eco'),
    heading(tr('Text', 'Szöveg')),
    font,
    slider(tr('Size', 'Méret'), s.size, 24, 120, 2, 'size'),
    slider(tr('Weight', 'Vastagság'), s.weight, 400, 900, 100, 'weight'),
    slider(tr('Opacity', 'Átlátszatlanság'), s.opacity, 20, 100, 1, 'opacity', (v) => `${v}%`),
    heading(tr('Position and timing', 'Hely és időzítés')),
    choices([tr('Top', 'Fent'), tr('Middle', 'Középen'), tr('Bottom', 'Lent')], 'place'),
    el('div', { className: 'row' },
      button(tr('− Earlier', 'Előbb −'), () => set({ shift: s.shift - 100 })),
      button(`${s.shift >= 0 ? '+' : ''}${(s.shift / 1000).toFixed(1)} s`, () => set({ shift: 0 })),
      button(tr('Later +', 'Később +'), () => set({ shift: s.shift + 100 }))),
    heading(tr('Colors', 'Színek')),
    el('div', { className: 'row' }, ...swatches, custom),
    heading(tr('Messages', 'Üzenetek')),
    choices([tr('Left', 'Balra'), tr('Center', 'Középen'), tr('Right', 'Jobbra')], 'align'),
    choices([tr('Quick', 'Gyors'), tr('Smooth', 'Lágy'), tr('Slow', 'Lassú')], 'motion'),
    toggle(tr('Accent color for messages', 'Kiemelőszín az üzenetekhez'), 'themed'),
    heading(tr('Icon', 'Ikon')),
    el('div', { className: 'row' }, ...icons),
    el('div', { className: 'row' }, button(tr('⟲ Reset', '⟲ Alaphelyzet'), () => glow.reset())),
    el('p', { className: 'note' }, tr(
      'Lyrics: LRCLIB · Fonts: SIL Open Font License · Ctrl+Alt+Shift+H hides the lyrics · Ctrl+Alt+Shift+Q quits',
      'Dalszövegek: LRCLIB · Betűtípusok: SIL Open Font License · Ctrl+Alt+Shift+H: elrejtés · Ctrl+Alt+Shift+Q: kilépés')),
  );
}

// ---- Gallery ----
const cards = new Map();
const visible = new Set();
const watcher = new IntersectionObserver((entries) => {
  for (const e of entries) visible[e.isIntersecting ? 'add' : 'delete'](Number(e.target.dataset.id));
});
function renderGallery() {
  watcher.disconnect();
  cards.clear();
  visible.clear();
  const ids = gallery(filter, state.settings.favorites);
  $('#gallery').replaceChildren(...ids.map((i) => {
    const canvas = el('canvas', { width: 520, height: i === 36 ? 300 : 220 });
    const star = button(isFavorite(i) ? '★' : '☆', (e) => { e.stopPropagation(); toggleFavorite(i); });
    const node = el('div', { className: `card ${state.settings.style === i ? 'on' : ''}`, onclick: () => set({ style: i }) },
      canvas, star, el('div', {}, styleName(i), el('span', { textContent: word(DATA.KINDS[i]) })));
    node.title = word(DATA.NOTES[i]);
    node.dataset.id = i;
    cards.set(i, { canvas, line: null, chat: null });
    watcher.observe(node);
    return node;
  }));
  if (!ids.length) {
    $('#gallery').append(el('p', { className: 'note' },
      tr('Save favorite styles with the star.', 'A csillaggal mentheted a kedvenc stílusaidat.')));
  }
}

function render() {
  const s = state.settings;
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = tr(...node.dataset.t.split('|'));
  $('#language').textContent = s.english ? 'HU' : 'EN';
  $('#caption b').textContent = styleName(s.style);
  $('#caption span').textContent = word(DATA.NOTES[s.style]);
  $('#filters').replaceChildren(...['All|Mind', 'Subtle|Finom', 'Motion|Mozgás', 'Glow|Fények', 'Favorites|Kedvencek']
    .map((n, i) => button(tr(...n.split('|')), () => { filter = i; render(); }, filter === i)));
  const key = [filter, s.english, s.favorites, s.font, s.weight].join();
  if (key !== shown) {
    shown = key;
    renderGallery();
  }
  for (const node of document.querySelectorAll('.card')) node.classList.toggle('on', Number(node.dataset.id) === s.style);
  renderPanel();
  renderPlayer();
}

// ---- Player card ----
function renderPlayer() {
  const { song, playing, captionOnly } = state;
  const active = Boolean(song.title);
  const status = !active ? tr('WAITING', 'VÁRAKOZÁS') : captionOnly ? tr('WINDOW TITLE', 'ABLAKCÍM')
    : playing ? tr('NOW PLAYING', 'LEJÁTSZÁS') : tr('PAUSED', 'SZÜNET');
  $('#source').textContent = `${song.apple ? 'APPLE MUSIC' : 'SPOTIFY'}   /   ${status}${state.local ? '   /   .lrc' : ''}`;
  $('#title').textContent = active ? song.title : tr('Play a track', 'Indíts el egy dalt');
  $('#artist').textContent = active ? song.artist || song.album : tr('Spotify or Apple Music', 'Spotify vagy Apple Music');
  const cover = $('#cover');
  const pixels = song.portrait?.pixels || song.cover;
  cover.classList.toggle('portrait', Boolean(song.portrait));
  const c = cover.getContext('2d');
  c.clearRect(0, 0, 96, 96);
  if (pixels) {
    const bgra = Uint8Array.from(atob(pixels), (ch) => ch.charCodeAt(0));
    const image = c.createImageData(96, 96);
    for (let i = 0; i < bgra.length; i += 4) image.data.set([bgra[i + 2], bgra[i + 1], bgra[i], 255], i);
    c.putImageData(image, 0, 0);
  } else {
    for (const [r, color] of [[48, '#15162a'], [40, '#0b1020'], [15, '#47e58b'], [6, '#101322']]) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(48, 48, r, 0, Math.PI * 2);
      c.fill();
    }
  }
}

// ---- Animation ----
const preview = $('#preview');
let scene = new SCENE.Scene();
const born = performance.now();
let last = 0;
const demoLines = (english) => (english
  ? ['Under the streetlights', 'The city wakes in blue', 'The last train rolls away', 'Shadows drift across the river', 'A quiet street at dawn']
  : ['Az utcai lámpák alatt', 'Kékben ébred a város', 'Elgurul az utolsó vonat', 'Árnyék fut a folyón', 'Hajnalodik az utcán'])
  .map((text, i) => ({ ms: i * 2200, text }));

function backdrop(ctx, w, h, style) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, ENGINE.css(DATA.TINTS[style][0]));
  g.addColorStop(1, ENGINE.css(ENGINE.mix(DATA.TINTS[style][1], 0x0b0b12, 0.55)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// The preview shows the current song if it has lyrics, sample lines otherwise.
const layer = document.createElement('canvas');
function drawPreview(at) {
  const s = state.settings;
  const w = Math.round(preview.clientWidth * devicePixelRatio);
  const h = Math.round(preview.clientHeight * devicePixelRatio);
  if (preview.width !== w || preview.height !== h) {
    preview.width = layer.width = w;
    preview.height = layer.height = h;
  }
  const live = state.lines.length > 0 && !state.captionOnly;
  const since = state.playing ? Date.now() - state.updatedAt : 0;
  const now = live ? state.position + since - s.shift : ((at - born) % 11000);
  const size = Math.min(s.size, Math.floor(h / 6));
  scene.frame(layer.getContext('2d'), w, h, {
    settings: { ...s, size }, lines: live ? state.lines : demoLines(s.english), track: live ? state.track : 'Glowline  /  Midnight',
    status: state.status, now, playing: live ? state.playing : true, level: 0,
  });
  const ctx = preview.getContext('2d');
  backdrop(ctx, w, h, s.style);
  ctx.drawImage(layer, 0, 0);
}

function drawCard(i, card, at) {
  const { canvas } = card;
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const s = state.settings;
  const sample = word(DATA.SAMPLES[i]);
  const t = ((at - born) % 3400) - 200;
  backdrop(ctx, w, h, i);
  if (i === 36) {
    card.chat ??= new CHAT.Chat();
    const lines = [{ ms: 0, text: sample }, { ms: 1100, text: tr('I see them', 'Igen, látom') }];
    layer2.width = w;
    layer2.height = h;
    card.chat.render(layer2.getContext('2d'), w, h, { ...s, size: 40, showNext: true }, DATA.FONTS, t + 200, 1,
      CHAT.snapshot('Glowline', lines, true, t + 200));
    ctx.drawImage(layer2, 0, 0);
    return;
  }
  card.line ??= ENGINE.layout(DATA.FONTS[s.font], 54, s.weight, sample, w);
  const progress = CORE.wordProgress(sample, 0, 2600, t);
  const base = { y: Math.floor(h / 2) - 44, alpha: 1 };
  if (i === 5) {
    const words = sample.split(/\s+/);
    const n = Math.min(progress.filter((p) => p >= 1).length, words.length - 1);
    const one = ENGINE.layout(DATA.FONTS[s.font], 70, s.weight, words[n], w);
    for (const sprite of one.words) ENGINE.draw(ctx, sprite, 70, base, accent(s) || ENGINE.rainbow(at / 8000), [accent(s), 0.7]);
    return;
  }
  STYLE.drawStyled(ctx, card.line, progress, i, base, accent(s), (at - born) / 1000);
}
const layer2 = document.createElement('canvas');

function animate(at) {
  requestAnimationFrame(animate);
  if (!state || at - last < 33) return;
  last = at;
  drawPreview(at);
  for (const i of visible) if (cards.has(i)) drawCard(i, cards.get(i), at);
  if (state.duration > 0) {
    const since = state.playing ? Date.now() - state.updatedAt : 0;
    $('#time').value = Math.min(1, (state.position + since) / state.duration);
  } else $('#time').value = 0;
}

// ---- Events ----
$('#language').onclick = () => set({ english: !state.settings.english });
$('#done').onclick = () => glow.hideMenu();
$('#prev').onclick = () => step(-1);
$('#next').onclick = () => step(1);
$('#cover').onclick = () => glow.profile();
for (const b of document.querySelectorAll('[data-key]')) b.onclick = () => glow.media(Number(b.dataset.key));
addEventListener('keydown', (e) => {
  if (!state || e.target.matches('input, select')) return;
  if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key.toLowerCase() === 'f') toggleFavorite(state.settings.style);
  else if (e.key.toLowerCase() === 'm') set({ style: 36 });
  else if (e.key === 'Home') $('#left').scrollTop = 0;
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file || !file.name.toLowerCase().endsWith('.lrc') || file.size > 2_000_000) return;
  const ok = await glow.lrc(await file.text());
  $('#hint').textContent = ok ? tr('Local .lrc loaded', 'Helyi .lrc betöltve')
    : tr('Play a track and drop a valid UTF-8 .lrc file', 'Indíts el egy dalt, majd húzz ide egy UTF-8 .lrc fájlt');
});

glow.onState((next) => {
  // Lyrics updates arrive often; rebuild the controls only when something visible changed.
  const sig = (s) => s && [CORE.serializeSettings(s.settings), s.hidden, s.song.title, s.song.artist, s.song.cover?.length,
    s.song.portrait?.id, s.playing, s.local, s.captionOnly].join();
  const changed = sig(next) !== sig(state);
  state = next;
  if (changed) render();
});
Promise.allSettled([...document.fonts].map((f) => f.load())).then(async () => {
  scene = new SCENE.Scene();
  state = await glow.state();
  render();
  requestAnimationFrame(animate);
});
