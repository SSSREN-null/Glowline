// Glowline: synced lyrics floating over your Windows desktop (Electron edition).
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, globalShortcut, nativeImage } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const core = require('../shared/core');
const DATA = require('../shared/data');
const BIG_STYLES = Array.from({ length: 21 }, (_, i) => i);
const { Player } = require('./player');

app.setName('Glowline');
app.setAppUserModelId('hu.sssren.glowline');
if (!app.requestSingleInstanceLock()) app.exit(0);

const resource = (...p) => app.isPackaged
  ? path.join(process.resourcesPath, ...p)
  : path.join(__dirname, '..', p[0] === 'helpers' ? '' : '../assets', ...p);
const settingsFile = () => path.join(app.getPath('userData'), 'settings.txt');

let settings = { ...core.DEFAULTS };
let overlay = null;
let menu = null;
let tray = null;
let hidden = false;
let quitting = false;
let saveTimer = null;
const helpers = new Map();
const portraits = new Map();
let portraitFor = null;

const player = new Player({ onChange: () => { placeOverlay(); broadcast(); lookupPortrait(); syncMeter(); }, getShift: () => settings.shift });

const powershell = (script, extra = {}) => spawn('powershell.exe',
  ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', resource('helpers', script)],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], ...extra });

/** Runs a line-printing helper and restarts it if it stops. */
function keepRunning(script, onLine) {
  if (helpers.has(script) || quitting) return;
  const child = powershell(script);
  helpers.set(script, child);
  readline.createInterface({ input: child.stdout }).on('line', line => {
    if (helpers.get(script) === child) onLine(line);
  });
  const restart = () => {
    if (helpers.get(script) !== child) return;
    helpers.delete(script);
    if (script === 'media.ps1' && !quitting) player.update('fail');
    if (!quitting) setTimeout(() => script === "meter.ps1" ? syncMeter() : keepRunning(script, onLine), 8000);
  };
  child.on('error', restart);
  child.on('exit', restart);
}
function stopHelper(script) {
  const child = helpers.get(script);
  helpers.delete(script);
  child?.kill();
}

function sendPulse(line) {
  const peak = Number(line);
  const value = Number.isFinite(peak) ? Math.min(1, Math.max(0, peak)) : 0;
  if (overlay && !overlay.isDestroyed() && overlay.isVisible() && !hidden) overlay.webContents.send('level', value);
  if (menu?.isVisible() && !menu.isMinimized()) menu.webContents.send('level', value);
}

function syncMeter() {
  if (quitting) return;
  const visible = !hidden || (menu?.isVisible() && !menu.isMinimized());
  const wanted = settings.beat && player.playing && visible && player.lines.length > 0;
  if (wanted) keepRunning('meter.ps1', sendPulse);
  else {
    stopHelper('meter.ps1');
    sendPulse(0);
  }
}

function lookupPortrait() {
  const s = player.song;
  if (s.apple || !s.title.trim() || !s.artist.trim() || s.portrait) return;
  const key = `${s.title}\n${s.artist}`;
  const hit = portraits.get(key);
  if (hit && hit.until > Date.now()) {
    if (hit.portrait) { s.portrait = hit.portrait; broadcast(); }
    return;
  }
  if (portraitFor?.key === key) return;
  const request = { key };
  portraitFor = request;
  setTimeout(() => {
    if (portraitFor !== request || player.song !== s || quitting) {
      if (portraitFor === request) portraitFor = null;
      return;
    }
    let out = '';
    const child = powershell('artist.ps1', { env: { ...process.env, GLOW_TITLE: s.title, GLOW_ARTIST: s.artist } });
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => { if (portraitFor === request) portraitFor = null; });
    child.on('close', () => {
      const [id, pixels] = out.trim().split('|');
      const portrait = /^[A-Za-z0-9]{22}$/.test(id) && core.artSide(pixels) === 256 ? { id, pixels } : null;
      portraits.set(key, { portrait, until: Date.now() + (portrait ? 3600000 : 180000) });
      if (portraits.size > 32) portraits.delete(portraits.keys().next().value);
      if (portraitFor === request) portraitFor = null;
      if (portrait && player.song === s && !quitting) {
        player.song.portrait = portrait;
        broadcast();
      }
    });
  }, 750);
}

function statusText() {
  const en = settings.english;
  const t = player.track;
  switch (player.status) {
    case 'loading': return en ? 'Finding timed lyrics…' : 'Időzített dalszöveg keresése…';
    case 'starting': return en ? 'Starting Glowline…' : 'Indul a Glowline…';
    case 'idle': return en ? 'Play a song in Spotify or Apple Music' : 'Indíts el egy számot a Spotifyban vagy az Apple Musicban';
    case 'fail': return en ? 'Windows media controls unavailable' : 'Nem sikerült olvasni a Windowsból.';
    case 'caption': return `${player.song.title} - ${player.song.artist}`;
    case 'none': return `${t} · ${en ? 'No synced lyrics' : 'Nincs időzített dalszöveg'}`;
    case 'error': return `${t} · ${en ? 'Lyrics unavailable' : 'Nem sikerült letölteni a dalszöveget'}`;
    default: return t;
  }
}

const describeDisplays = () => {
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map(d => ({ id: d.id, label: d.label || '',
    width: d.size.width, height: d.size.height, primary: d.id === primary }));
};
const snapshot = () => ({
  displays: describeDisplays(), settings, hidden, song: player.song, track: player.track, lines: player.lines, local: player.local,
  status: statusText(), kind: player.status, position: player.position, correction: player.correction,
  screenPosition: player.screenPosition, playbackRate: player.playbackRate,
  updatedAt: player.updatedAt, duration: player.duration, playing: player.playing, captionOnly: player.captionOnly,
});
function broadcast() {
  const state = snapshot();
  for (const win of [overlay, menu]) if (win && !win.isDestroyed()) win.webContents.send('state', state);
}

/** The strip of the screen the lyrics live in (sizes are in physical pixels, like in v25). */
function placeOverlay() {
  if (!overlay || overlay.isDestroyed()) return;
  const display = core.chooseDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay(), settings.displayId);
  const big = core.isBigScreen({ settings, lines: player.lines, song: player.song, captionOnly: player.captionOnly });
  const next = core.overlayBounds(display, settings, big, player.lines.length > 0);
  const now = overlay.getBounds();
  if (Object.keys(next).some((key) => next[key] !== now[key])) {
    // Windows will not shrink a non-resizable window.
    overlay.setResizable(true);
    overlay.setBounds(next);
    overlay.setResizable(false);
  }
  if (hidden) overlay.hide();
  else if (!overlay.isVisible()) overlay.showInactive();
  // Keep the editor reachable above the non-interactive full-screen layer.
  if (menu && menu.isVisible() && !menu.isMinimized()) {
    const above = big && !hidden;
    if (menu.isAlwaysOnTop() !== above) {
      menu.setAlwaysOnTop(above, above ? 'screen-saver' : 'normal');
      if (above) menu.moveTop();
    }
  }
}

const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false };
const page = (name) => path.join(__dirname, '..', 'renderer', name);
const iconPath = () => resource('icons', `${settings.icon}.ico`);

function createOverlay() {
  overlay = new BrowserWindow({
    width: 800, height: 240, frame: false, transparent: true, resizable: false, movable: false, focusable: false,
    skipTaskbar: true, hasShadow: false, show: false, webPreferences,
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true);
  overlay.loadFile(page('overlay.html'));
  overlay.once('ready-to-show', () => { placeOverlay(); broadcast(); });
}

function showMenu() {
  if (menu) {
    if (menu.isMinimized()) menu.restore();
    menu.show();
    placeOverlay();
    menu.focus();
    syncMeter();
    return;
  }
  menu = new BrowserWindow({
    // Frameless and transparent, so the page can draw its own title bar and rounded corners (also on Windows 10).
    // Windows cannot resize or maximize such a window natively: toggleMaximize does it by hand.
    width: Math.min(1180, screen.getPrimaryDisplay().workAreaSize.width),
    height: Math.min(780, screen.getPrimaryDisplay().workAreaSize.height), frame: false, transparent: true, resizable: false, maximizable: false, title: 'Glowline',
    icon: iconPath(), show: false, webPreferences,
  });
  restoreBounds = null;
  menu.setMenu(null);
  menu.webContents.on('console-message', (e) => trace(`menu console: ${e.message}`));
  menu.loadFile(page('menu.html'));
  menu.once('ready-to-show', () => { menu.show(); placeOverlay(); broadcast(); syncMeter(); });
  menu.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  menu.webContents.on('will-navigate', (e) => e.preventDefault());
  // Closing only destroys the window; Glowline stays next to the clock.
  menu.on('minimize', syncMeter);
  menu.on('restore', syncMeter);
  menu.on('closed', () => { menu = null; syncMeter(); });
}

let restoreBounds = null;
function toggleMaximize() {
  if (!menu) return;
  const next = restoreBounds || screen.getDisplayMatching(menu.getBounds()).workArea;
  restoreBounds = restoreBounds ? null : menu.getBounds();
  menu.setResizable(true);
  menu.setBounds(next);
  menu.setResizable(false);
  menu.webContents.send('maximized', Boolean(restoreBounds));
}

function trayMenu() {
  const en = settings.english;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: en ? 'Open' : 'Megnyitás', click: showMenu },
    { label: hidden ? (en ? 'Show lyrics' : 'Felirat megjelenítése') : (en ? 'Hide lyrics' : 'Felirat elrejtése'), click: toggleHidden },
    { label: en ? 'Big screen' : 'Nagy képernyő', type: 'checkbox', checked: settings.big, click: () => change({ big: !settings.big }) },
    { label: en ? 'Next favorite' : 'Következő kedvenc', click: nextFavorite },
    { label: en ? 'Messages' : 'Üzenetek', click: () => change({ style: 36, big: false }) },
    { type: 'separator' },
    { label: en ? 'Quit' : 'Kilépés', click: () => app.quit() },
  ]));
}
function nextFavorite() {
  const ids = settings.big ? BIG_STYLES.filter(i => settings.bigFavorites & (1 << i)) : core.gallery(4, settings.favorites);
  const current = settings.big ? settings.bigStyle : settings.style;
  const next = ids.find(i => i > current) ?? ids[0];
  if (next !== undefined) change(settings.big ? { bigStyle: next } : { style: next });
}
function toggleHidden() {
  hidden = !hidden;
  placeOverlay();
  trayMenu();
  syncMeter();
  broadcast();
}

/** Puts (or updates) the desktop shortcut so it carries the chosen icon. */
function shortcut() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const target = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const icon = path.join(app.getPath('userData'), `icon-${settings.icon}.ico`);
  try {
    fs.copyFileSync(iconPath(), icon);
    shell.writeShortcutLink(path.join(app.getPath('desktop'), 'Glowline.lnk'), 'create', { target, icon, iconIndex: 0 });
  } catch (e) {
    console.error('Shortcut failed:', e.message);
  }
}
function applyIcon() {
  const image = nativeImage.createFromPath(iconPath());
  tray.setImage(image);
  menu?.setIcon(image);
}

function change(patch) {
  const oldIcon = settings.icon;
  const clean = Object.fromEntries(Object.entries(patch || {})
    .filter(([k, v]) => k in core.DEFAULTS && typeof v === typeof core.DEFAULTS[k]));
  settings = core.parseSettings(core.serializeSettings({ ...settings, ...clean }));
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
  if (oldIcon !== settings.icon) { applyIcon(); shortcut(); }
  trayMenu();
  placeOverlay();
  syncMeter();
  broadcast();
}
function save() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), core.serializeSettings(settings));
  } catch (e) {
    console.error('Saving settings failed:', e.message);
  }
}

function mediaKey(code) {
  if (![0xb0, 0xb1, 0xb3].includes(code)) return;
  powershell('mediakey.ps1', { env: { ...process.env, GLOW_KEY: String(code) } }).on('error', () => {});
}

ipcMain.handle('state', () => snapshot());
ipcMain.handle('menu-art', (event, key) =>
  (event.sender === menu?.webContents || event.sender === overlay?.webContents) &&
  Number.isSafeInteger(key) && key > 0 && key === player.song.artKey ? player.menuArt : null);
ipcMain.on('change', (_e, patch) => {
  if (patch?.favorites !== undefined && typeof patch.favorites !== 'bigint') delete patch.favorites;
  change(patch);
});
ipcMain.on('reset', () => change({ ...core.DEFAULTS, english: settings.english, favorites: settings.favorites, bigFavorites: settings.bigFavorites }));
ipcMain.on('toggle-hidden', toggleHidden);
ipcMain.on('hide-menu', () => menu?.close());
ipcMain.on('minimize', () => menu?.minimize());
ipcMain.on('maximize', toggleMaximize);
ipcMain.on('media', (_e, code) => mediaKey(code));
ipcMain.on('profile', () => {
  const id = player.song.portrait?.id;
  if (id) shell.openExternal(`https://open.spotify.com/artist/${id}`);
});
ipcMain.on('retry-lyrics', (event, key) => {
  if (event.sender === menu?.webContents) player.retryLyrics(key);
});
ipcMain.handle('lrc', (event, text, trackKey) => {
  const song = player.song;
  return event.sender === menu?.webContents && typeof text === 'string' && text.length < 2_000_000 &&
    trackKey === JSON.stringify([song.title, song.artist, song.album, song.apple]) && player.loadLocal(text);
});

/** Smoke test: reports what the settings window rendered and saves a screenshot of it. */
// Exercise the packaged React overlay with local fixtures, never the user's player.
async function inspectBigScreen() {
  const page = overlay.webContents;
  const sample = {
    ...snapshot(), hidden: false, playing: false, position: 2350, updatedAt: Date.now(),
    correction: 0, duration: 10000, captionOnly: false,
    song: { title: 'Preview', artist: 'Glowline', album: '', apple: false, portrait: null,
      cover: Buffer.alloc(256 * 256 * 4, 100).toString('base64') },
    lines: [{ ms: 0, text: 'Intro' }, { ms: 2000, text: 'Blue light over the city' }, { ms: 5000, text: 'Next' }],
  };
  const names = await page.executeJavaScript('BIG.NAMES.map(pair => pair[0])');
  if (names.length !== 21) throw Error('Expected 21 screen styles');
  for (let i = 0; i < names.length; i++) {
    // Swap actual BGRA buffers on the same song. Test the final composited
    // CSS base color, including styles with light paper and custom gradients.
    for (const red of [true, false]) {
    const cover = Buffer.alloc(256 * 256 * 4, Buffer.from(red ? [20, 32, 230, 255] : [230, 32, 20, 255])).toString('base64');
    page.send('state', { ...sample, song: { ...sample.song, cover }, settings: { ...core.DEFAULTS, big: true, bigStyle: i } });
    const check = await page.executeJavaScript(`new Promise(resolve => {
      const start = performance.now();
      function read() {
        const root = document.querySelector('#big .big');
        const found = root && (root.classList.contains('k' + ${i}) ||
          (root.classList.contains('show') && root.querySelector('.mode-name')?.textContent === ${JSON.stringify(names[i])}));
        if (found && root.querySelector('img') && root.querySelector('.line, .phrase, .bubble') && document.querySelector('#c').hidden) {
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.fillStyle = getComputedStyle(root).backgroundColor;
          ctx.fillRect(0,0,1,1);
          const [r, g, b] = ctx.getImageData(0,0,1,1).data;
          if (g === 32 && (${red} ? r === 230 && b === 20 : b === 230 && r === 20)) return resolve(true);
        }
        if (performance.now() - start > 1000) return resolve(false);
        setTimeout(read, 20);
      }
      read();
    })`);
    if (!check) throw Error('Failed to display ' + names[i] + (red ? ' red' : ' blue'));
    }
  }
  trace('album palette verified red and blue ' + names.length * 2);
  trace('big screen styles verified ' + names.length);

  // The actual menu bundle must fit dense cues in both a narrow and a wide
  // preview. These fixtures never go through the settings-save IPC channel.
  const preview = menu.webContents;
  const dense = 'Árvíztűrő tükörfúrógép a fényben, ' +
    'megszentségteleníthetetlenségeskedéseitekért '.repeat(2) + 'éjfél után';
  const fixture = { ...sample, position: 2220,
    lines: [{ ms: 0, text: 'Intro' }, { ms: 2000, text: dense }, { ms: 2330, text: 'Outro' }] };
  async function expectView(view, predicate, label) {
    const ok = await view.executeJavaScript(`new Promise(resolve => {
      const start = performance.now();
      function check() {
        if ((${predicate})()) return resolve(true);
        if (performance.now() - start > 2400) return resolve(false);
        setTimeout(check, 35);
      }
      check();
    })`);
    if (!ok) {
      const details = await view.executeJavaScript(`JSON.stringify({
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        meter: document.querySelector('.spectrum .bars')?.dataset.meter,
        center: Array.from(document.querySelectorAll('.spectrum .bars i')).slice(30,34).map(i => i.style.transform)
      })`);
      throw Error('Screen check failed: ' + label + ' ' + details);
    }
  }
  // Metadata-only tracks use real album art and never fabricate a lyric.
  const artwork = { ...sample, lines: [], kind: 'none', position: 5000,
    settings: { ...core.DEFAULTS, big: true, coverOnly: true },
    song: {...sample.song, title: 'No lyrics fixture', artist: 'Glowline'} };
  page.send('state', artwork);
  await expectView(page, `() => {
    const view = document.querySelector('.artwork-only');
    return view?.querySelector('h1')?.textContent === 'No lyrics fixture' &&
      view.querySelector('.artwork-sleeve img') && view.querySelector('.artwork-status').textContent.includes('No timed lyrics') &&
      view.querySelector('.artwork-rail > div').style.transform === 'scaleX(0.5)' && document.querySelector('#c').hidden;
  }`, 'artwork when no lyrics');
  preview.send('state', artwork);
  await expectView(preview, "() => document.querySelector('#retry-lyrics')?.textContent === 'Try again'", 'retry unavailable lyrics');
  preview.send('state', {...artwork, kind: 'loading'});
  await expectView(preview, "() => !document.querySelector('#retry-lyrics')", 'prevent duplicate retry');
  preview.send('state', {...artwork, kind: 'error', settings: {...artwork.settings, english: false}});
  await expectView(preview, "() => document.querySelector('#retry-lyrics')?.textContent === 'Újrapróbálás'", 'Hungarian retry');
  trace('lyrics retry states verified');
  preview.send('state', artwork);
  await expectView(preview, "() => !!document.querySelector('#album-preview-toggle') && !!document.querySelector('#hero .lineBox')", 'album preview choice');
  await preview.executeJavaScript("document.querySelector('#album-preview-toggle').click(); true");
  await expectView(preview, "() => document.querySelector('#hero .artwork-only h1')?.textContent === 'No lyrics fixture'", 'album preview');
  await preview.executeJavaScript("document.querySelector('#album-preview-toggle').click(); true");
  await expectView(preview, "() => !!document.querySelector('#hero .lineBox') && !document.querySelector('#hero .artwork-only')", 'style preview restored');
  page.send('state', {...artwork, settings: {...artwork.settings, coverOnly: false}});
  await expectView(page, "() => !document.querySelector('.artwork-only') && !document.querySelector('#c').hidden", 'artwork fallback disabled');
  const displays = [
    {id: 20, label: 'Main', width: 1920, height: 1080, primary: true},
    {id: -20, label: 'Second', width: 1200, height: 900, primary: false}
  ];
  preview.send('state', {...sample, displays, settings: {...core.DEFAULTS, displayId: -20}});
  await expectView(preview, `() => {
    const selector = document.querySelector('#display-target');
    return selector?.value === '-20' && selector.options.length === 3 && selector.selectedOptions[0].text.includes('1200×900');
  }`, 'secondary display');
  preview.send('state', {...sample, displays: displays.slice(0,1), settings: {...core.DEFAULTS, displayId: -20, english: false}});
  await expectView(preview, `() => document.querySelector('#display-target')?.selectedOptions[0]?.text.includes('Leválasztva')`, 'display disconnect');
  trace('artwork fallback and monitor selector verified');
  const library = { ...sample, settings: { ...core.DEFAULTS, big: true, bigStyle: 10,
    bigFavorites: 1 << 10, english: false, background: true } };
  preview.send('state', library);
  await expectView(preview, `() => document.querySelectorAll('.screen-choices button').length === 21 &&
    document.querySelector('.big-nav button')?.getAttribute('aria-pressed') === 'true' &&
    document.querySelector('#hero .album-light[data-contrast=true] .chat') &&
    document.querySelector('#style-search') && document.querySelector('#open-lrc') &&
    document.documentElement.lang === 'hu'`, 'Hungarian library');
  await preview.executeJavaScript("document.querySelector('.fav-filter').click(); true");
  await expectView(preview, `() => document.querySelectorAll('.screen-choices button').length === 1 &&
    document.querySelector('.screen-choices button b').textContent.includes('Buborékok')`, 'screen favorites');
  await preview.executeJavaScript(`document.querySelector('.fav-filter').click();
    const searchBox = document.querySelector('#style-search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(searchBox,'szolepcso');
    searchBox.dispatchEvent(new Event('input',{bubbles:true})); true`);
  await expectView(preview, `() => document.querySelectorAll('.screen-choices button').length === 1 &&
    document.querySelector('.screen-choices button b').textContent.includes('Szólépcső')`, 'accentless search');
  await preview.executeJavaScript(`document.querySelector('#style-search').dispatchEvent(
    new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true`);
  await expectView(preview, "() => document.querySelectorAll('.screen-choices button').length === 21", 'clear search');
  trace('library verified: favorites, accentless search, escape, local lyrics and contrast');
  const white = { ...fixture.song, cover: Buffer.alloc(256 * 256 * 4, 255).toString('base64') };
  for (const [width, height] of [[640, 360], [320, 480], [840, 360]]) {
    await preview.executeJavaScript(`Object.assign(document.getElementById('hero').style,
      { width: '${width}px', height: '${height}px', maxHeight: 'none' }); true`);
    for (let bigStyle = 0; bigStyle < names.length; bigStyle++) {
      if (bigStyle === 10) continue; // Chat has its own page and seek assertions below.
      const single = [1, 8, 18].includes(bigStyle);
      const lines = single ? [{ ms: 2000, text: 'Árvíztűrőmegszentségteleníthetetlenségeskedéseitekért' }] : fixture.lines;
      const payload = { ...fixture, lines, song: width === 840 ? white : fixture.song, settings: { ...core.DEFAULTS, big: true, bigStyle, size: 96, english: width === 840 } };
      preview.send('state', payload);
      await expectView(preview, `() => {
        const card = document.querySelectorAll('.screen-choices button');
        const box = document.querySelector('#hero .lineBox, #hero .phrase');
        const p = box?.firstElementChild;
        const root = document.querySelector('#hero .big');
        if (${width} === 840 && root) {
          const veil = root.querySelector('.reading-light');
          const aura = root.querySelector('.aura');
          if (veil && Number(getComputedStyle(veil).opacity) < .65) return false;
          if (aura && Number(getComputedStyle(aura).opacity) > .25) return false;
          if ([2,3,11,17].includes(${bigStyle})) {
            const cover = root.querySelector('.cover, .sleeve')?.getBoundingClientRect();
            if (!cover || !box || cover.right > box.getBoundingClientRect().left) return false;
          }
        }
        return card.length === 21 && card[${bigStyle}].getAttribute('aria-pressed') === 'true' &&
          p && p.textContent.includes('Árvíztűrő') && p.offsetHeight > 0 &&
          p.offsetHeight <= box.clientHeight + 1 && p.offsetWidth <= box.clientWidth + 1 &&
          Array.from(p.children).every(span => span.offsetWidth <= box.clientWidth + 1);
      }`, 'fit ' + width + 'x' + height + ' ' + names[bigStyle]);
    }
    // Same line, three clock positions. Verify a real page change without
    // shrinking a paragraph to fit or restarting the word clock on rewind.
    const paragraph = 'Kezdet ' + 'hosszú sorok között a felirat olvasható marad, '.repeat(10) + 'Befejezés';
    for (const bigStyle of [6, 11]) {
      const reading = { ...sample, duration: 10000,
        lines: [{ ms: 0, text: paragraph }, { ms: 10000, text: 'Outro' }],
        settings: { ...core.DEFAULTS, big: true, bigStyle, size: 72, english: width === 640 } };
      for (const position of [0, 9900, 0]) {
        preview.send('state', { ...reading, position });
        await expectView(preview, `() => {
          const nodes = document.querySelectorAll('#hero .lineBox p, #hero .phrase p');
          if (nodes.length !== 1) return false;
          const p = nodes[0];
          const active = ${position} ? 'Befejezés' : 'Kezdet';
          const selected = ${bigStyle} === 6
            ? Array.from(p.children).filter(el => !el.querySelector('b')).pop()
            : p.querySelector('.lit');
          return selected?.textContent === active && p.children.length < 24 &&
            parseFloat(getComputedStyle(p).fontSize) >= 9 &&
            p.offsetHeight <= p.parentElement.clientHeight + 1;
        }`, 'paragraph ' + width + ' ' + names[bigStyle] + ' ' + position);
      }
    }
    const chat = { ...fixture, position: 2329, settings: { ...core.DEFAULTS,
      big: true, bigStyle: 10, english: false, size: 96, align: 2, themed: true } };
    preview.send('state', chat);
    await expectView(preview, `() => {
      const room = document.querySelector('#hero .chat.align-2');
      const msg = room?.querySelector('[data-active="true"]');
      const box = msg?.querySelector('.bubble');
      if (!room || !box || !box.textContent.includes('után') || Number(msg.dataset.page) <= 0) return false;
      const rect = box.getBoundingClientRect(), safe = room.getBoundingClientRect();
      return rect.top >= safe.top + safe.height * .11 && rect.bottom <= safe.bottom + 1 &&
        box.scrollWidth <= box.clientWidth + 1 && !room.querySelector('.dots');
    }`, 'bubble page ' + width);
    preview.send('state', { ...chat, position: 2000, settings: { ...chat.settings, showNext: false, align: 0 } });
    await expectView(preview, `() => {
      const room = document.querySelector('#hero .chat.align-0');
      const live = room?.querySelector('[data-active="true"]');
      return room?.querySelectorAll('.bubble').length === 1 && live?.dataset.page === '0' &&
        live.textContent.includes('Árvíztűrő') && !live.textContent.includes('után');
    }`, 'bubble seek ' + width);
  }
  // Hosted Windows sessions may inherit reduced motion. Exercise both settings
  // inside the smoke-test renderers only, leaving the host preference intact.
  const views = [preview, page];
  for (const view of views) view.debugger.attach();
  const emulateMotion = value => Promise.all(views.map(view =>
    view.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value }]
    })));
  await emulateMotion('no-preference');
  // Deliver an actual 512px PNG through the same on-demand menu IPC as
  // Windows artwork. The smoke process has no active media session.
  const artKey = 501;
  const png = nativeImage.createFromBitmap(Buffer.alloc(512 * 512 * 4, 255),
    { width: 512, height: 512 }).toPNG().toString('base64');
  const card = { ...sample, playing: true, updatedAt: Date.now(),
    song: { ...sample.song, artKey }, settings: { ...core.DEFAULTS, big: false, english: false, eco: false } };
  try {
    player.song.artKey = artKey;
    player.menuArt = 'data:image/png;base64,' + png;
    preview.send('state', card);
    await expectView(preview, `() => {
      const img = document.querySelector('#player #cover');
      const disc = document.querySelector('#player .vinyl');
      return img?.naturalWidth === 512 && img.naturalHeight === 512 &&
        disc && getComputedStyle(disc).animationName === 'player-spin' &&
        getComputedStyle(disc).animationPlayState === 'running' &&
        document.querySelector('#keys button:nth-child(2)')?.getAttribute('aria-label') === 'Szünet';
    }`, 'menu full resolution');
    preview.send('state', { ...card, playing: false, settings: { ...card.settings, english: true },
      song: { ...card.song, title: 'Next', artKey: 0 } });
    await expectView(preview, `() => {
      const images = document.querySelectorAll('#player #cover');
      return images.length === 1 && images[0].naturalWidth === 256 &&
        getComputedStyle(document.querySelector('#player .vinyl')).animationPlayState === 'paused' &&
        document.querySelector('#keys button:nth-child(2)')?.getAttribute('aria-label') === 'Play' &&
        document.querySelector('#player #title')?.textContent === 'Next';
    }`, 'menu artwork fallback and pause');
    const largeKey = artKey + 1;
    player.song.artKey = largeKey;
    player.menuArt = nativeImage.createFromBitmap(Buffer.alloc(1024 * 1024 * 4, 192),
      { width: 1024, height: 1024 }).toDataURL();
    const hd = { ...card, playing: false, song: { ...card.song, title: 'Árvíztűrő '.repeat(16),
      artist: 'Long artist '.repeat(16), artKey: largeKey }, settings: { ...card.settings, big: true, bigStyle: 0 } };
    for (const view of views) view.send('state', hd);
    await Promise.all(views.map(view => expectView(view, `() => {
      const root = document.querySelector('.big.k0');
      const badge = root?.querySelector('.badge');
      const cover = root?.querySelector('.cover img');
      const icon = badge?.querySelector('img');
      if (!badge || icon?.naturalWidth !== 1024 || cover?.naturalWidth !== 1024) return false;
      const rect = badge.getBoundingClientRect(), screen = root.getBoundingClientRect();
      return rect.right <= screen.right && rect.top >= screen.top && rect.bottom < screen.top + screen.height * .15 &&
        badge.querySelector('.track-source')?.textContent.includes('Szünet') &&
        badge.querySelector('b').scrollWidth > badge.querySelector('b').clientWidth &&
        badge.querySelector('small').scrollWidth > badge.querySelector('small').clientWidth &&
        getComputedStyle(icon).objectFit === 'contain';
    }`, '1024px sleeve and track card')));
    for (const view of views) view.send('state', { ...hd, song: { ...sample.song, title: 'Changed' } });
    await Promise.all(views.map(view => expectView(view, `() =>
      document.querySelector('.badge b')?.textContent === 'Changed' &&
      document.querySelector('.badge img')?.naturalWidth === 256 &&
      document.querySelector('.k0 .cover img')?.naturalWidth === 256`, 'no stale full-screen sleeve')));
    trace('HD sleeve and track card verified 1024px, long title, artist and fallback in both views');
    trace('menu artwork verified 512px, fallback 256px, spin, pause and bilingual controls');
  } finally {
    delete player.song.artKey;
    player.menuArt = null;
  }
  // A 400ms final line with a positive user shift used to end on word one.
  // Check both renderers, including a rewind and an album change with the
  // same track title. No media or external playback session is required.
  for (const bigStyle of [10, 18, 20]) {
    const tail = { ...sample, lines: [{ ms: 9500, text: 'one two six ten' }],
      settings: { ...core.DEFAULTS, big: true, bigStyle, shift: 100, english: bigStyle !== 20 } };
    for (const position of [9600, 9999, 9601]) {
      const expected = position === 9999 ? 'ten' : 'one';
      const payload = { ...tail, position, song: { ...sample.song, album: position === 9601 ? 'Alternate' : 'Original' } };
      for (const view of views) view.send('state', payload);
      await Promise.all(views.map(view => expectView(view, `() => {
        const root = document.querySelector('.big.k10, .big.stack, .big.minimal');
        if (!root || !root.classList.contains('${bigStyle === 10 ? 'k10' : bigStyle === 18 ? 'stack' : 'minimal'}')) return false;
        const active = root.querySelectorAll('.phrase .lit, .msg[data-active="true"] .newWord');
        return active.length === 1 && active[0].textContent.trim() === '${expected}' &&
          active[0].getBoundingClientRect().height > 0;
      }`, 'short ending ' + bigStyle + ' ' + position)));
    }
  }
  trace('shifted final cue and rewind verified in both views 18');
  const timed = core.parseLrc('[00:00]red <00:00.12>green <00:00.89>blue');
  for (const bigStyle of [0, 10, 20]) {
    for (const [position, expected] of [[890, 'blue'], [119, 'red'], [120, 'green']]) {
      const fixture = { ...sample, lines: timed, position: 0, screenPosition: position,
        playbackRate: 1.5, settings: { ...core.DEFAULTS, big: true, bigStyle } };
      for (const view of views) view.send('state', fixture);
      await Promise.all(views.map(view => expectView(view, `() => {
        const node = document.querySelector('${bigStyle === 0 ? '.k0 .line [data-singing=true]' : bigStyle === 10 ? '.k10 .newWord' : '.minimal .lit'}');
        return node?.textContent.trim() === '${expected}' && node.offsetHeight > 0;
      }`, 'precise word ' + bigStyle + ' ' + position)));
    }
  }
  trace('enhanced timing and seeks verified 18');
  // Hold a short synthetic conversation at known positions. Verify that
  // the plate expands independently of the words, then hand off the dots.
  const conversation = { ...sample, playing: true, updatedAt: Date.now() + 15000,
    song: { ...sample.song, title: 'Conversation' },
    lines: [{ ms: 0, text: 'one heart', onsets: [0, 900] }, { ms: 3000, text: 'Hello' }],
    settings: { ...core.DEFAULTS, big: true, bigStyle: 10, motion: 2, eco: false, showNext: true } };
  const chatCheck = (predicate, label) => Promise.all(views.map(view => expectView(view, predicate, label)));
  const showChat = (position, playing = true) => {
    for (const view of views) view.send('state', { ...conversation, position, playing });
  };
  showChat(0);
  await chatCheck(`() => {
    const row = document.querySelector('.chat [data-active=true]');
    if (row?.querySelector('.newWord')?.textContent !== 'one' || !row.querySelector('.chat-skin')) return false;
    window.initialPlateWidth = row.offsetWidth;
    return row.offsetWidth > 0;
  }`, 'first bubble');
  showChat(2350);
  await chatCheck(`() => {
    const row = document.querySelector('.chat [data-active=true]');
    return row?.offsetWidth > window.initialPlateWidth && row.querySelector('.newWord')?.textContent === 'heart' &&
      row.querySelectorAll('.react span').length === 1 && row.textContent.split('❤').length === 2 &&
      document.querySelectorAll('.chat .dots i').length === 3 &&
      getComputedStyle(row.querySelector('.chat-skin')).position === 'absolute';
  }`, 'one heart and three dots');
  showChat(3000);
  await chatCheck(`() => {
    const row = document.querySelector('.chat [data-active=true]');
    return row?.dataset.line === '1' && row.querySelector('.newWord')?.textContent === 'Hello' &&
      !document.querySelector('.chat .dots') && document.querySelectorAll('.chat .chat-skin').length === 2;
  }`, 'typing handoff');
  showChat(0, false);
  await chatCheck(`() => {
    const room = document.querySelector('.chat[data-still=true]');
    return room?.querySelector('.newWord')?.textContent === 'one' && !room.querySelector('.react,.dots') &&
      room.getAnimations({subtree:true}).length === 0;
  }`, 'paused rewind');
  trace('smooth bubbles verified in both views: growth, single reaction, typing handoff and paused rewind');
  const typewriter = { ...sample, playing: true, position: 0, updatedAt: Date.now(),
    settings: { ...core.DEFAULTS, big: true, bigStyle: 6 },
    lines: [{ ms: 0, text: 'a\u0301👩‍💻 következő' }, { ms: 9000, text: 'Vége' }] };
  // Give the active cluster a deterministic time origin on slow CI machines.
  typewriter.updatedAt += 3000;
  preview.send('state', typewriter);
  await expectView(preview, `() => {
    const glyphs = document.querySelectorAll('#hero .k6 .glyph');
    return glyphs.length === 2 && glyphs[1].textContent === '👩‍💻';
  }`, 'typewriter graphemes');
  const quick = { ...typewriter, position: 290,
    lines: [{ ms: 0, text: 'egy két három négy' }, { ms: 300, text: 'Vége' }] };
  preview.send('state', quick);
  await expectView(preview, `() => {
    const words = document.querySelectorAll('#hero .k6 .line > span');
    return words.length === 4 && words[3].textContent === 'négy' &&
      !document.querySelector('#hero .k6 .line b');
  }`, 'instant fast words');
  preview.send('state', { ...quick, playing: false, position: 0 });
  await expectView(preview, `() => {
    const future = document.querySelectorAll('#hero .k6 .line b');
    return future.length === 3 && Array.from(future).every(b => getComputedStyle(b).visibility === 'hidden');
  }`, 'typewriter rewind');
  trace('typewriter graphemes, quick words and rewind verified');
  const vinyl = { ...sample, playing: true, updatedAt: Date.now(),
    settings: { ...core.DEFAULTS, big: true, bigStyle: 2 } };
  preview.send('state', vinyl);
  await expectView(preview, `() => {
    const sleeve = document.querySelector('#hero .k2 .cover');
    return sleeve && getComputedStyle(sleeve).animationPlayState === 'running';
  }`, 'spinning sleeve');
  preview.send('state', { ...vinyl, playing: false });
  await expectView(preview, `() => {
    const layers = document.querySelectorAll('#hero .k2.paused .cover, #hero .k2.paused .blob');
    return layers.length === 4 && Array.from(layers).every(node =>
      getComputedStyle(node).animationPlayState === 'paused');
  }`, 'freeze sleeve and background');
  trace('sleeve and background pause verified');
  // Exercise the same IPC channel as the Windows audio helper in both bundles.
  const spectrum = { ...sample, playing: true, updatedAt: Date.now(),
    settings: { ...core.DEFAULTS, big: true, bigStyle: 19, beat: true } };
  const both = (predicate, label) => Promise.all(views.map(view =>
    expectView(view, predicate, label + (view === page ? ' overlay' : ' preview'))));
  for (const view of views) view.send('state', spectrum);
  await both("() => document.querySelectorAll('.spectrum .bars[data-meter=live] i').length === 64", 'spectrum ready');
  await both(`() => {
    const orbit = document.querySelector('.spectrum .album-fx .ribbon');
    return orbit && getComputedStyle(orbit).animationName === 'gl-orbit' &&
      getComputedStyle(orbit).animationPlayState === 'running';
  }`, 'album orbit');
  const hit = () => {
    sendPulse('1.5');
    sendPulse('0');
  };
  hit();
  const pulses = setInterval(hit, 100);
  try {
    await both(`() => {
    const b = document.querySelectorAll('.spectrum .bars i');
    const height = i => parseFloat(b[i].style.transform.slice(7));
    return height(30) > .9 && height(30) <= 1 && height(30) === height(33) && height(31) < .1;
    }`, 'mirrored pulse');
  } finally { clearInterval(pulses); }
  await emulateMotion('reduce');
  await both("() => !document.querySelector('.album-fx')", 'reduced motion scene cleanup');
  await both("() => !!document.querySelector('.spectrum .bars[data-meter=idle]')", 'motion preference');
  await emulateMotion('no-preference');
  await both("() => !!document.querySelector('.spectrum .bars[data-meter=live]')", 'resume motion');
  for (const view of views) view.debugger.detach();
  for (const view of views) view.send('state', { ...spectrum, playing: false });
  await both(`() => document.querySelector('.spectrum.paused') &&
    Array.from(document.querySelectorAll('.bars i')).every(i => i.style.transform === 'scaleY(0.06)' ||
      i.style.transform === 'scaleY(0.060)')`, 'paused meter');
  for (const view of views) view.send('state', { ...spectrum, settings: { ...spectrum.settings, eco: true, beat: false } });
  await both("() => document.querySelectorAll('.spectrum.eco .bars i').length === 32", 'eco meter');
  sendPulse('1');
  await both("() => parseFloat(document.querySelectorAll('.spectrum .bars i')[15].style.transform.slice(7)) < .1", 'disabled meter');
  await both("() => !document.querySelector('.album-fx')", 'eco scene cleanup');
  trace('album motion verified in preview and overlay, including reduced motion and eco');
  trace('spectrum meter verified in preview and overlay; pause, eco and beat off');
  await preview.executeJavaScript("document.getElementById('hero').removeAttribute('style'); true");
  preview.send('state', snapshot());
  page.send('state', snapshot());
  await expectView(preview, "() => !document.querySelector('#hero .big') && document.querySelectorAll('.card').length === 37", 'windowed gallery');
  await expectView(page, "() => !document.querySelector('#big .big') && !document.querySelector('#c').hidden", 'windowed canvas');
  trace('long lyric page transitions, size and rewind verified 18');
  trace('preview fit verified 60; white cover and ultrawide verified; bubble page and seek verified 6; windowed mode restored');
}

async function inspectMenu() {
  try {
    const cards = await menu.webContents.executeJavaScript("document.querySelectorAll('.card').length");
    await inspectBigScreen();
    trace(`menu cards ${cards}`);
    if (process.env.GLOW_SHOT) fs.writeFileSync(process.env.GLOW_SHOT, (await menu.webContents.capturePage()).toPNG());
  } catch (e) {
    trace(`menu check failed: ${e.message}`);
  }
}

// The smoke test in the build workflow needs to see where a start or quit gets stuck.
const trace = (msg) => { if (process.argv.includes('--smoke-test')) console.log(msg); };
if (process.argv.includes('--smoke-test')) {
  process.on('uncaughtException', (e) => { console.log(e.stack); app.exit(1); });
  process.on('unhandledRejection', (e) => { console.log(e?.stack || e); app.exit(1); });
}
app.on('will-quit', () => trace('will-quit'));
app.on('quit', () => trace('quit'));
app.on('second-instance', showMenu);
app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  quitting = true;
  trace('before-quit');
  clearTimeout(saveTimer);
  save();
  for (const script of [...helpers.keys()]) stopHelper(script);
});

app.whenReady().then(() => {
  trace('ready');
  try {
    settings = core.parseSettings(fs.readFileSync(settingsFile(), 'utf8'));
  } catch { /* first start */ }
  tray = new Tray(nativeImage.createFromPath(iconPath()));
  tray.setToolTip('Glowline');
  tray.on('click', showMenu);
  trayMenu();
  createOverlay();
  showMenu();
  // Ctrl+Alt+Shift, so AltGr characters on a Hungarian keyboard stay usable.
  globalShortcut.register('Control+Alt+Shift+H', toggleHidden);
  globalShortcut.register('Control+Alt+Shift+F', () => change({ big: !settings.big }));
  globalShortcut.register('Control+Alt+Shift+Q', () => app.quit());
  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(event, () => { placeOverlay(); broadcast(); });
  // Fallback for changes in native bounds (e.g. moving the taskbar).
  setInterval(placeOverlay, 1000);
  if (!process.argv.includes('--smoke-test')) {
    if (process.platform === 'win32') keepRunning('media.ps1', (line) => player.update(line));
    else player.update('none');
  }
  console.log(`Glowline ${app.getVersion()} started with ${DATA.STYLES.length} styles`);
  if (process.argv.includes('--smoke-test')) setTimeout(async () => { await inspectMenu(); trace('quitting'); app.quit(); }, 6000);
});
