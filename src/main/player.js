// Turns the media helper's output into the current song, timed lyrics and a smooth clock.
const { parseLrc, bestMatch, playbackPosition, clockAnchor, artSide } = require('../shared/core');

const b64 = (s) => Buffer.from(s || '', 'base64').toString('utf8');

async function fetchLyrics(title, artist, durationMs, get = fetch, signal) {
  const seconds = durationMs / 1000;
  const query = `track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`;
  const json = async (url) => {
    const res = await get(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000), headers: { 'User-Agent': 'Glowline/26' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
    return res.json();
  };
  const exact = await json(`https://lrclib.net/api/get?${query}&duration=${Math.round(seconds)}`).catch(() => null);
  signal?.throwIfAborted();
  if (exact?.syncedLyrics) {
    const lines = parseLrc(exact.syncedLyrics);
    if (lines.length) return lines;
  }
  const found = bestMatch(await json(`https://lrclib.net/api/search?${query}`), seconds);
  return found ? parseLrc(found) : [];
}

class Player {
  constructor({ onChange, getShift, fetcher = fetchLyrics, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    Object.assign(this, { onChange, getShift, fetcher, sleep });
    this.artSerial = 0;
    this.recent = [];
    this.missing = 0;
    this.generation = 0;
    this.clear('starting');
  }

  clear(status) {
    this.menuArt = null;
    this.song = { title: '', artist: '', album: '', apple: false, cover: null, portrait: null };
    this.track = '';
    this.lines = [];
    this.local = false;
    this.status = status;
    this.position = 0;
    this.screenPosition = undefined;
    this.playbackRate = 1;
    this.correction = 0;
    this.duration = 0;
    this.playing = false;
    this.updatedAt = Date.now();
    this.captionOnly = false;
  }

  /** The song position right now (without the user's timing shift). */
  now(at = Date.now()) {
    return playbackPosition(this, at);
  }

  cacheKey() {
    const { title, artist, album, apple } = this.song;
    return JSON.stringify([title, artist, album, apple]);
  }

  retryLyrics(key) {
    if (!this.track || key !== this.cacheKey() || !['none', 'error'].includes(this.status)) return false;
    void this.start(this.song.title, this.song.artist, this.track, this.duration);
    this.onChange();
    return true;
  }

  remember(track, duration, lines, local) {
    if (!lines.length) return;
    this.recent = this.recent.filter((r) => r.track !== track || Math.abs(r.duration - duration) > 2000);
    this.recent.unshift({ track, duration, lines, local });
    this.recent.length = Math.min(this.recent.length, 8);
  }

  /** A dropped .lrc file replaces the lyrics of the current track. */
  loadLocal(text) {
    const lines = parseLrc(text);
    if (!lines.length || !this.track) return false;
    this.request?.abort();
    this.generation++;
    this.lines = lines;
    this.local = true;
    this.status = 'ok';
    this.remember(this.cacheKey(), this.duration, lines, true);
    this.onChange();
    return true;
  }

  /** One line from media.ps1: ok|playing|position|length|title|artist|album|source */
  update(line) {
    const f = String(line).trim().split('|');
    if (f[0] === 'art') return this.art(f.slice(1));
    if (f[0] !== 'ok' || f.length < 7 || !f[4]) return this.idle(f);
    this.missing = 0;
    const playing = f[1] === '1';
    const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
    const reported = Math.max(0, number(f[2]));
    const duration = Math.max(0, number(f[3]));
    const [title, artist, album] = [b64(f[4]), b64(f[5]), b64(f[6])];
    const apple = f[7] === 'apple';
    const s = this.song;
    const changed = this.captionOnly || s.title !== title || s.artist !== artist || s.album !== album || s.apple !== apple;
    const track = artist ? `${title} - ${artist}` : title;
    const shift = this.getShift();
    const stamp = Date.now();
    const rate = Number(f[8]) / 1000;
    const playbackRate = rate >= .25 && rate <= 4 ? rate : 1;
    const age = stamp - Number(f[9]);
    const measured = reported + (playing && age > 0 && age < 2000 ? age * playbackRate : 0);
    const { position, correction } = clockAnchor(this, measured, stamp,
      playing && this.playing && !changed, playbackRate, duration);
    const stablePause = !changed && !playing && !this.playing &&
      this.position === position && this.duration === duration && this.playbackRate === playbackRate;
    this.screenPosition = position;
    this.playbackRate = playbackRate;
    if (changed) this.menuArt = null;
    if (changed) this.song = { title, artist, album, apple, cover: null, portrait: null };
    Object.assign(this, { captionOnly: false, position, correction, playing, duration, updatedAt: stamp, shift });
    if (title && changed) this.start(title, artist, track, duration);
    if (!stablePause) this.onChange();
  }

  idle(f) {
    // Ignore brief metadata dropouts, but clear a stopped session.
    if (++this.missing <= 4 && this.track && f[0] !== 'fail') return;
    if (!this.song.title && (this.status === 'idle' && f[0] === 'none' || this.status === 'fail' && f[0] === 'fail')) return;
    this.request?.abort();
    this.generation++;
    if (f[0] === 'window' && f.length === 3 && f[1]) {
      const [title, artist] = [b64(f[1]), b64(f[2])];
      const same = this.captionOnly && this.song.title === title && this.song.artist === artist;
      if (same) return;
      const keep = same ? this.song : null;
      this.clear('caption');
      this.captionOnly = true;
      this.song = keep || { ...this.song, title, artist };
    } else {
      this.clear(f[0] === 'fail' ? 'fail' : 'idle');
    }
    this.onChange();
  }

  art(f) {
    const [title, artist, album] = [b64(f[0]), b64(f[1]), b64(f[2])];
    const s = this.song;
    if ((f.length !== 5 && f.length !== 6) || artSide(f[4]) !== 256 || s.title !== title || s.artist !== artist || s.album !== album
      || s.apple !== (f[3] === 'apple')) return;
    s.cover = f[4];
    const png = f[5];
    this.menuArt = png && png.length <= 5700000 && png.startsWith('iVBORw0KGgo') &&
      !/[^A-Za-z0-9+/=]/.test(png) ? 'data:image/png;base64,' + png : null;
    s.artKey = this.menuArt ? ++this.artSerial : 0;
    this.onChange();
  }

  async start(title, artist, track, duration) {
    this.track = track;
    this.lines = [];
    this.local = false;
    this.request?.abort();
    const key = this.cacheKey();
    const token = ++this.generation;
    const known = this.recent.find((r) => r.track === key && Math.abs(r.duration - duration) <= 2000);
    if (known) {
      this.lines = known.lines;
      this.local = known.local;
      this.status = 'ok';
      return;
    }
    this.status = 'loading';
    this.request = new AbortController();
    const { signal } = this.request;
    let found = null;
    // A network error is retried; "no lyrics" is not.
    for (let attempt = 0; attempt < 3 && found === null && token === this.generation; attempt++) {
      try {
        found = await this.fetcher(title, artist, duration, undefined, signal);
      } catch {
        if (signal.aborted) return;
        if (attempt < 2) await this.sleep(650 * (attempt + 1));
      }
    }
    if (token !== this.generation) return;
    this.status = found === null ? 'error' : found.length ? 'ok' : 'none';
    this.lines = found || [];
    this.remember(key, duration, this.lines, false);
    this.onChange();
  }
}

module.exports = { Player, fetchLyrics };
