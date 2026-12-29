const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/shared/core');
const { Player } = require('../src/main/player');

test('lrc: repeated timestamps and offset', () => {
  const lines = core.parseLrc('[offset:+80]\n[00:02.07][00:14.10]Test\n[00:01.00]First\n[00:NaN]bad');
  assert.deepStrictEqual(lines.map((l) => l.ms), [920, 1990, 14020]);
  assert.deepStrictEqual(core.parseLrc('[ar:Artist]\n[00:01.00]'), []);
});
test('old settings files still load', () => {
  const s = core.parseSettings('36 4 2 58 -200 1 0 1 700 87 11141120 3 1 0');
  assert.deepStrictEqual([s.style, s.size, s.shift, s.opacity, s.motion, s.align], [36, 58, -200, 87, 1, 1]);
  const n = core.parseSettings('36 4 2 58 -200 1 0 1 700 87 11141120 3 1 0 0 68719476736 2 1 0');
  assert.ok(!n.english && n.themed && n.favorites === 1n << 36n && n.motion === 2 && n.align === 0);
  assert.strictEqual(core.parseSettings(core.serializeSettings(n)).favorites, n.favorites);
});
test('clock corrections never jump backwards', () => {
  assert.deepStrictEqual(core.syncClock(2030, 1910, true), [2030, -40]);
  assert.deepStrictEqual(core.syncClock(2030, 400, true), [400, 0]);
  assert.deepStrictEqual(core.syncClock(2030, 1910, false), [1910, 0]);
});
test('line changes scroll continuously', () => {
  for (const gap of [55, 200, 600, 3000]) {
    const t = 1000 + gap;
    const left = core.displacement(t, 1000, t, 700, 400);
    const right = core.displacement(t, t, t + 400, gap, 1200);
    assert.ok(Math.abs(1 + left - right) < 0.001);
  }
});
const b = (s) => Buffer.from(s).toString('base64');
const line = (title) => `ok|1|1000|120000|${b(title)}|${b('C - D')}|${b('ALBUM')}|spotify`;
test('player loads lyrics, ignores late answers and survives dropouts', async () => {
  let release;
  const slow = new Promise((r) => { release = r; });
  const player = new Player({ onChange() {}, getShift: () => 0,
    fetcher: (title) => (title === 'old' ? slow : Promise.resolve([{ ms: 0, text: title }])) });
  player.update(line('old'));
  player.update(line('A - B'));
  release([{ ms: 0, text: 'stale' }]);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(player.song.title, 'A - B');
  assert.strictEqual(player.lines[0].text, 'A - B');
  for (let i = 0; i < 4; i++) player.update('none');
  assert.strictEqual(player.lines.length, 1);
  player.update('none');
  assert.strictEqual(player.lines.length, 0);
});
test('emoji follows the words of the lyrics', () => {
  globalThis.CORE = core;
  require('../src/shared/emoji.js');
  const { emojiFor } = globalThis.BIG;
  assert.deepStrictEqual(['Night,', 'loved', 'szívem', 'éjszaka', 'the', 'égig'].map(emojiFor), ['🌙', '❤️', '❤️', '🌙', null, null]);
});

test('big screen follows seeks, repeated timestamps and the last word', () => {
  const lines = [{ ms: 500, text: 'a b' }, { ms: 2500, text: 'old' }, { ms: 2500, text: 'new line' }];
  assert.deepStrictEqual(core.lyricAt([], 0), { line: -1, word: 0 });
  assert.deepStrictEqual(core.lyricAt(lines, 499), { line: -1, word: 0 });
  assert.deepStrictEqual(core.lyricAt(lines, 2500), { line: 2, word: 0 });
  assert.deepStrictEqual(core.lyricAt(lines, 99999), { line: 2, word: 1 });
  assert.deepStrictEqual(core.lyricAt(lines, 1300), { line: 0, word: 1 });
  assert.deepStrictEqual(core.lyricAt(lines, 500), { line: 0, word: 0 });
});
test('All big styles persist and older style indices stay intact', () => {
  globalThis.CORE = core;
  require('../src/shared/emoji.js');
  assert.equal(globalThis.BIG.NAMES.length, 21);
  for (let bigStyle = 0; bigStyle < 21; bigStyle++) {
    const serialized = core.serializeSettings({ ...core.DEFAULTS, big: true, bigStyle });
    assert.equal(core.parseSettings(serialized).bigStyle, bigStyle);
  }
});

test('full screen accepts both Windows cover and artist thumbnail pixels', () => {
  for (const size of [96, 256]) {
    const raw = Buffer.alloc(size * size * 4, 117).toString('base64');
    assert.equal(core.artSide(raw), size);
    assert.equal(core.artSide(raw.slice(1)), 0);
    assert.equal(core.artSide('!' + raw.slice(1)), 0);
  }
  assert.equal(core.artSide(null), 0);
});

test('short cues and rapid single-word styles skip lengthy entrances', () => {
  const lines = [{ ms: 100, text: 'one' }, { ms: 250, text: 'egy két három négy öt' },
    { ms: 1250, text: 'end' }];
  assert.equal(core.fastCue(lines, -1, false), false);
  assert.equal(core.fastCue(lines, 0, false), true);
  assert.equal(core.fastCue(lines, 1, false), false);
  assert.equal(core.fastCue(lines, 1, true), true);
  assert.equal(core.fastCue(lines, 2, true), false);
});

test('bubble pages stay word-aligned, bounded and reversible on a seek', () => {
  const words = ('nyár 🌙 ' + 'hosszú'.repeat(22) + ' a b c d '.repeat(24)).trim().split(/\s+/);
  const pages = [];
  for (let word = 0; word < words.length; word++) {
    const { start, end } = core.bubblePage(words, word);
    assert.ok(start <= word && end === word + 1);
    assert.ok(end - start <= 16);
    assert.ok(end - start === 1 || words.slice(start, end).join(' ').length <= 80);
    if (start === word) pages.push(start);
  }
  assert.ok(pages.length > 3);
  assert.deepStrictEqual(core.bubblePage(words, 2), { start: 2, end: 3 });
  assert.deepStrictEqual(core.bubblePage(words, 0), { start: 0, end: 1 });
  assert.deepStrictEqual(core.bubblePage([], 0), { start: 0, end: 0 });
  assert.equal(core.bubblePage(words, Number.MAX_SAFE_INTEGER).end, words.length);
});

test('typing only appears before a real upcoming cue during playback', () => {
  const lines = [{ ms: 5000, text: 'Intro' }, { ms: 5200, text: 'Quick' }, { ms: 9200, text: 'End' }];
  assert.equal(core.bubbleTyping(lines, -1, 2000, true), false);
  assert.equal(core.bubbleTyping(lines, -1, 4700, true), true);
  assert.equal(core.bubbleTyping(lines, 0, 5100, true), false);
  assert.equal(core.bubbleTyping(lines, 1, 9000, true), true);
  assert.equal(core.bubbleTyping(lines, 1, 9000, false), false);
  assert.equal(core.bubbleTyping(lines, 1, 9200, true), false);
  assert.equal(core.bubbleTyping(lines, 2, 9300, true), false);
});

test('word lookup follows painted progress on seeks, live edits and repeating timestamps', () => {
  const lines = [{ ms: 100, text: 'skip' }, { ms: 100, text: '' }, { ms: 3000, text: 'end' }];
  for (const text of ['', 'Árvíz 🌙 tükör', 'one', 'a bb ccc '.repeat(60)]) {
    lines[1].text = text;
    for (const next of [3000, 480, 1000]) {
      lines[2].ms = next;
      for (let now = next - 1; now >= 100; now -= 7) {
        const progress = core.wordProgress(text, 100, next, now);
        const first = progress.findIndex(p => p < 1);
        assert.deepStrictEqual(core.lyricAt(lines, now), {
          line: 1, word: first < 0 ? Math.max(0, progress.length - 1) : first
        });
      }
    }
  }
});

test('phrase pages keep short cues whole, prefer punctuation and retain original indices', () => {
  const words = Array(30).fill('alpha');
  words[13] = 'alpha,';
  assert.deepStrictEqual(core.phrasePages(words, 850), [0]);
  assert.deepStrictEqual(core.phrasePages(words.slice(0, 10), 9000), [0]);
  const balanced = Array(28).fill('alpha');
  balanced[12] = 'alpha,';
  assert.deepStrictEqual(core.phrasePages(balanced, 6000), [0, 13]);
  for (let count = 1; count <= 150; count++) {
    const tokens = Array.from({ length: count }, (_, i) => i % 9 ? 'tükör' : '👩‍💻'.repeat(i + 1));
    const starts = core.phrasePages(tokens, 7200);
    assert.ok(starts.length <= 12);
    const pages = starts.map((start, i) => tokens.slice(start, starts[i + 1]));
    assert.ok(pages.every(page => page.length));
    assert.deepStrictEqual(pages.flat(), tokens);
  }
});

test('short final cues use the track end, including a shifted lyric clock', () => {
  const lines = [{ ms: 9500, text: 'one two six ten' }];
  const end = 10000 - 100;
  assert.equal(core.fastCue(lines, 0, true, end), true);
  assert.equal(core.screenCue(lines, 9500, end, false, true).delay, 90);
  assert.equal(core.screenCue(lines, 9899, end, false, false).word, 3);
  assert.equal(core.screenCue(lines, 9501, end, false, false).word, 0);
  assert.equal(core.lyricAt(lines, 9899).word, 0);
  assert.equal(core.cueEnd(lines, 0, 0), 14500);
  assert.equal(core.cueEnd(lines, 0, 9400), 14500);
});

test('screen clock wakes for typing, words, duplicate timestamps and demo wrap', () => {
  const lines = [{ ms: 2000, text: 'skip' }, { ms: 2000, text: 'two six' }, { ms: 4200, text: 'one two six ten' }];
  const at = now => core.screenCue(lines, now, 6400, true, true);
  assert.equal(at(0).delay, 1300);
  assert.equal(at(1300).typing, true);
  assert.equal(at(1300).delay, 700);
  assert.equal(core.screenCue(lines, 1300, 6400, true, false).typing, false);
  assert.equal(at(2000).line, 1);
  assert.equal(at(2000).delay, 720);
  assert.equal(at(2720).word, 1);
  assert.equal(at(2720).delay, 710);
  assert.equal(at(6399).word, 3);
  assert.equal(at(6399).delay, 1);
  assert.equal(at(0).line, -1);
});

test('high resolution menu art is separate from the overlay and expires with the track', () => {
  const player = new Player({ onChange() {}, getShift: () => 0, fetcher: async () => [] });
  const tag = title => Buffer.from(title).toString('base64') + '|QQ==|Qg==|spotify';
  const thumb = Buffer.alloc(256 * 256 * 4, 80).toString('base64');
  const png = 'iVBORw0KGgoAAAANSUhEUg==';
  player.update('ok|1|0|9000|' + tag('First'));
  player.update('art|' + tag('First') + '|' + thumb + '|' + png);
  assert.equal(player.song.cover, thumb);
  assert.equal(player.song.artKey, 1);
  assert.equal(player.menuArt, 'data:image/png;base64,' + png);
  assert.ok(!JSON.stringify(player.song).includes(png));
  player.update('ok|1|0|9000|' + tag('Second'));
  player.update('art|' + tag('First') + '|' + thumb + '|' + png);
  assert.equal(player.menuArt, null);
  assert.equal(player.song.cover, null);
  player.update('art|' + tag('Second') + '|' + thumb);
  assert.equal(player.song.cover, thumb);
  assert.equal(player.song.artKey, 0);
});

test('album tint follows the main sleeve region, skips dark framing and keeps neutrals', () => {
  const primary = [143, 51, 30];
  const pixels = new Uint8ClampedArray(100 * 100 * 4);
  for (let i = 0; i < 10000; i++) {
    const x = i % 100, y = Math.floor(i / 100);
    const rgb = x < 20 || x >= 80 || y < 20 || y >= 80 ? [4,4,4]
      : x < 25 ? [0,255,255] : primary;
    pixels.set([...rgb, 255], i * 4);
  }
  assert.deepStrictEqual(core.albumPalette(pixels, 100)[0], primary);
  pixels.fill(255);
  assert.deepStrictEqual(core.albumPalette(pixels, 100)[0], [255,255,255]);
});

test('screen follows enhanced LRC onsets, offset, repetitions, invalid timing and seeks', () => {
  const lines = core.parseLrc('[offset:100]\n[00:01.00][00:05.00]<00:01.00>red <00:01.12>green <00:01.89>blue<00:02.30>');
  assert.equal(lines[0].text, 'red green blue');
  assert.deepStrictEqual(lines[0].onsets, [0, 120, 890]);
  for (const ms of [4900, 900]) {
    const at = dt => core.screenCue(lines, ms + dt, 8000, false, true);
    assert.equal(at(890).word, 2);
    assert.equal(at(119).word, 0);
    assert.equal(at(119).delay, 1);
    assert.equal(at(120).wordMs, 770);
    assert.equal(at(889).word, 1);
  }
  const bad = core.parseLrc('[00:01]a <00:00.50>b');
  assert.deepStrictEqual(bad, [{ms:1000, text:'a b'}]);
});

test('screen uses neighboring pace before long breaks, without changing line starts', () => {
  const lines = [0,1000,2000,11000].map(ms => ({ms, text:'a b c d'}));
  assert.equal(core.screenCue(lines, 2999, 13000, false, true).word, 3);
  assert.equal(core.screenCue(lines, 10999, 13000, false, true).line, 2);
  assert.equal(core.screenCue(lines, 11000, 13000, false, true).line, 3);
});

test('screen clock catches forward drift immediately and accepts playback speed', () => {
  const p = new Player({onChange() {}, getShift: () => 0, fetcher: async () => []});
  const update = (ms, speed) => p.update('ok|1|' + ms + '|10000|QQ==|Qg==|Qw==|spotify|' + speed);
  update(1000, 1000);
  update(1420, 1500);
  assert.equal(p.screenPosition, 1420);
  assert.equal(p.playbackRate, 1.5);
  update(110, 0);
  assert.equal(p.screenPosition, 110);
  assert.equal(p.playbackRate, 1);
});

test('saved screen favorites and all six weights survive reopening without affecting window favorites', () => {
  for (let weight = 400; weight <= 900; weight += 100) {
    const source = { ...core.DEFAULTS, weight, favorites: 1n << 36n, bigFavorites: (1 << 20) | 1 };
    const saved = core.serializeSettings(source);
    assert.deepStrictEqual(core.parseSettings(saved), source);
    assert.equal(core.parseSettings(saved.split(' ').slice(0, -3).join(' ')).bigFavorites, 0);
  }
});
test('bilingual gallery search handles accents and multiple terms', () => {
  const labels = ['Kinetic stack', 'Szólépcső', '19'];
  assert.equal(core.styleMatches('szolepcso', labels), true);
  assert.equal(core.styleMatches('19 STACK', labels), true);
  assert.equal(core.styleMatches('19 bubbles', labels), false);
});
test('preview and player share rate, pause and seek behavior', () => {
  const media = { position: 50, screenPosition: 300, updatedAt: 1000, playing: true, playbackRate: 1.5 };
  assert.equal(core.playbackPosition(media, 1600), 1200);
  assert.equal(core.playbackPosition(media, 999), 300);
  assert.equal(core.playbackPosition({ ...media, playing: false }, 2500), 300);
  assert.equal(core.playbackPosition({ ...media, screenPosition: 0 }, 1000), 0);
});

test('small playback jitter is reconciled monotonically, while seeks and rate changes snap', () => {
  const state = { position: 1000, screenPosition: 1000, duration: 3000, playbackRate: 1.5, playing: true, updatedAt: 1000, correction: 0 };
  const anchor = core.clockAnchor(state, 1510, 1400, true, 1.5, 3000);
  assert.deepStrictEqual(anchor, { position: 1600, correction: -90 });
  const corrected = { ...state, ...anchor, screenPosition: anchor.position, updatedAt: 1400 };
  assert.equal(core.playbackPosition(corrected, 1400), 1600);
  assert.equal(core.playbackPosition(corrected, 1600), 1882);
  assert.equal(core.playbackPosition(corrected, 5000), 3000);
  assert.deepStrictEqual(core.clockAnchor(state, 400, 1400, true, 1.5, 3000), { position: 400, correction: 0 });
  assert.deepStrictEqual(core.clockAnchor(state, 1510, 1400, false, 1.5, 3000), { position: 1510, correction: 0 });
  assert.deepStrictEqual(core.clockAnchor(state, 1510, 1400, true, 1, 3000), { position: 1510, correction: 0 });
  assert.deepStrictEqual(core.clockAnchor(state, 3500, 1400, true, 1.5, 3000), { position: 3000, correction: 0 });
});

test('windowed progress follows the exact same word onsets as big screen', () => {
  const lines = core.parseLrc('[00:01.00]red <00:01.12>green <00:01.89>blue\n[00:03.00]final');
  assert.deepStrictEqual(core.cueProgress(lines, 0, 1000, 3500), [0,0,0]);
  assert.deepStrictEqual(core.cueProgress(lines, 0, 1060, 3500), [.5,0,0]);
  assert.deepStrictEqual(core.cueProgress(lines, 0, 1120, 3500), [1,0,0]);
  assert.deepStrictEqual(core.cueProgress(lines, 0, 1890, 3500), [1,1,0]);
  assert.deepStrictEqual(core.cueProgress(lines, 1, 3250, 3500), [.5]);
  for (let now = 1000; now < 3000; now += 11) {
    const at = core.screenCue(lines, now, 3500, false, true);
    const progress = core.cueProgress(lines, at.line, now, 3500);
    const word = progress.findIndex(p => p < 1);
    assert.equal(at.word, word < 0 ? progress.length - 1 : word);
  }
  assert.deepStrictEqual(core.cueProgress(lines, -1, 50, 3500), []);
});

test('display preferences survive old settings and a monitor disconnect', () => {
  const primary = { id: 8, scaleFactor: 1, bounds: {x: 0, y: 0, width: 1920, height: 1080}, workArea: {x: 0, y: 0, width: 1920, height: 1040} };
  const secondary = { id: -20, scaleFactor: 1.5, bounds: {x: -1200, y: -100, width: 1200, height: 900}, workArea: {x: -1200, y: -100, width: 1200, height: 870} };
  const settings = { ...core.DEFAULTS, displayId: secondary.id, big: true, coverOnly: false };
  assert.deepStrictEqual(core.parseSettings(core.serializeSettings(settings)), settings);
  const old = core.parseSettings(core.serializeSettings(settings).split(' ').slice(0, -2).join(' '));
  assert.equal(old.displayId, 0);
  assert.equal(old.coverOnly, true);
  assert.equal(core.chooseDisplay([primary, secondary], primary, 0), primary);
  assert.equal(core.chooseDisplay([primary, secondary], primary, secondary.id), secondary);
  assert.equal(core.chooseDisplay([primary], primary, secondary.id), primary);
  assert.deepStrictEqual(core.overlayBounds(secondary, settings, true, true), secondary.bounds);
  assert.deepStrictEqual(core.overlayBounds(secondary, {...settings, place: 2, size: 60}, false, true), {x: -1200, y: 590, width: 1200, height: 180});
  const bubble = core.overlayBounds(secondary, {...settings, style: 36, align: 2, place: 0, size: 120}, false, true);
  assert.equal(bubble.x + bubble.width, 0);
  assert.equal(bubble.y, -100);
  assert.ok(bubble.height <= secondary.workArea.height);
});

test('artwork fallback respects mode, captions, and the user toggle', () => {
  const state = { settings: {...core.DEFAULTS, big: true}, lines: [], song: {title: ''}, captionOnly: false };
  assert.equal(core.isBigScreen(state), false);
  state.song.title = 'Local fixture';
  assert.equal(core.isBigScreen(state), true);
  state.captionOnly = true;
  assert.equal(core.isBigScreen(state), false);
  state.captionOnly = false;
  state.settings.coverOnly = false;
  assert.equal(core.isBigScreen(state), false);
  state.lines = [{ms: 0, text: 'test'}];
  assert.equal(core.isBigScreen(state), true);
  state.settings.big = false;
  assert.equal(core.isBigScreen(state), false);
});

test('unchanged paused helper reports do not repeatedly notify the renderers', async () => {
  let changes = 0;
  const p = new Player({onChange() { changes++; }, getShift: () => 0, fetcher: async () => []});
  const paused = 'ok|0|1200|6000|QQ==|Qg==|Qw==|spotify|1000';
  p.update(paused);
  await new Promise(resolve => setImmediate(resolve));
  const settled = changes;
  p.update(paused);
  p.update(paused);
  assert.equal(changes, settled);
  assert.equal(p.now(Date.now() + 3000), 1200);
  p.update(paused.replace('|1200|', '|200|'));
  assert.equal(changes, settled + 1);
  assert.equal(p.now(Date.now() + 3000), 200);
});

test('message history keeps original word indices through gaps and backward seeks', () => {
  const vm = require('node:vm');
  const scope = { CORE: core, ENGINE: { canvas: () => ({}) } };
  vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../src/renderer/chat.js'), 'utf8'), scope);
  const lines = core.parseLrc('[00:01]a <00:01.08>b <00:01.92>c\n[00:03]\n[00:04]next');
  const snap = now => scope.CHAT.snapshot('Fixture', lines, false, now, 4300);
  assert.equal(snap(4200).list[0].source, 2);
  assert.equal(snap(4200).list[0].end, 4300);
  assert.equal(snap(1100).list[0].end, 3000);
  assert.equal(snap(1100).list[1].source, 2);
  for (const now of [1920, 1079, 1080, 1919, 1000]) {
    const { source } = snap(now).list[0];
    const word = core.cueProgress(lines, source, now, 4300).findIndex(p => p < 1);
    assert.equal(word, core.lyricAt(lines, now, 4300).word);
    assert.equal(word, now < 1080 ? 0 : now < 1920 ? 1 : 2);
  }
  const many = Array.from({length: 12000}, (_, ms) => ({ms, text: 'sample'}));
  assert.equal(scope.CHAT.snapshot('', many, true, 11000).list.length, 7);
  assert.equal(scope.CHAT.snapshot('', many, true, 0).list.length, 2);
});

test('retry belongs to the active recording, ignores double clicks and protects local lyrics', async () => {
  const calls = [];
  const player = new Player({onChange() {}, getShift: () => 0,
    fetcher: (...args) => new Promise(resolve => calls.push({signal: args[4], resolve}))});
  player.update(line('A'));
  const old = player.cacheKey();
  player.update(line('B'));
  assert.ok(calls[0].signal.aborted);
  calls[1].resolve([]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(player.retryLyrics(old), false);
  assert.equal(player.retryLyrics(player.cacheKey()), true);
  assert.equal(player.retryLyrics(player.cacheKey()), false);
  assert.equal(player.loadLocal('[00:01]Local'), true);
  assert.ok(calls[2].signal.aborted);
  calls.forEach(c => c.resolve([{ms:0,text:'Late'}]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(player.lines[0].text, 'Local');
  assert.equal(player.retryLyrics(player.cacheKey()), false);
  player.update(line('B').replace(b('ALBUM'), b('Other album')));
  assert.equal(player.local, false);
  assert.equal(calls.length, 4);
  player.update(line('B'));
  assert.equal(player.local, true);
  assert.ok(calls[3].signal.aborted);
});

test('invalid exact lyrics fall back to a timed match and cancellation skips the search', async () => {
  const { fetchLyrics } = require('../src/main/player');
  let calls = 0;
  const get = async () => ({ok:true, json: async () => ++calls === 1 ?
    {syncedLyrics:'untimed'} : [{duration: 20, syncedLyrics:'[00:02]Fixture'}]});
  assert.equal((await fetchLyrics('Song','Artist',20000,get))[0].ms, 2000);
  const controller = new AbortController();
  await assert.rejects(fetchLyrics('Song','Artist',20000,async () => {
    controller.abort();
    return {status:404};
  }, controller.signal), {name:'AbortError'});
});
