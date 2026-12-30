// Canvas drawing for the preview and the gallery cards, outside React's render cycle.
import { tr, word } from './text';

const born = performance.now();
const layer = document.createElement('canvas');
export const demo = (english: boolean): Line[] => (english
  ? ['Under the streetlights', 'The city wakes in blue', 'The last train rolls away', 'Shadows drift across the river', 'A quiet street at dawn']
  : ['Az utcai lámpák alatt', 'Kékben ébred a város', 'Elgurul az utolsó vonat', 'Árnyék fut a folyón', 'Hajnalodik az utcán'])
  .map((text, i) => ({ ms: i * 2200, text }));

export const position = (s: GlowState) => CORE.playbackPosition(s, Date.now());
let peak = 0, lastSample = 0;
glow.onLevel(value => { peak = value; lastSample = performance.now(); });

function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number, style: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, ENGINE.css(DATA.TINTS[style][0]));
  g.addColorStop(1, ENGINE.css(ENGINE.mix(DATA.TINTS[style][1], 0x0b0b12, 0.55)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** The preview shows the current song if it has lyrics, sample lines otherwise. */
export function drawPreview(canvas: HTMLCanvasElement, scene: any, state: GlowState, at: number) {
  const s = state.settings;
  const w = Math.round(canvas.clientWidth * devicePixelRatio);
  const h = Math.round(canvas.clientHeight * devicePixelRatio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const live = state.lines.length > 0 && !state.captionOnly;
  scene.frame(layer.getContext('2d'), w, h, {
    settings: { ...s, size: Math.min(s.size, Math.floor(h / 6)) },
    lines: live ? state.lines : demo(s.english),
    track: live ? state.track : 'Glowline  /  Midnight',
    status: state.status,
    duration: live ? state.duration : 11000,
    now: live ? position(state) - s.shift : (at - born) % 11000,
    playing: live ? state.playing : true,
    level: live && state.playing && s.beat && at - lastSample < 450 ? peak : 0
  });
  const ctx = canvas.getContext('2d')!;
  backdrop(ctx, w, h, s.style);
  ctx.drawImage(layer, 0, 0);
}

export interface CardCache { key: string; line: any; chat: any }

export function drawCard(canvas: HTMLCanvasElement, i: number, cache: CardCache, s: Settings, at: number) {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const sample = word(s.english, DATA.SAMPLES[i]);
  const t = ((at - born) % 3400) - 200;
  const key = [sample, s.font, s.weight].join();
  if (cache.key !== key) Object.assign(cache, { key, line: null, chat: null });
  backdrop(ctx, w, h, i);
  if (i === 36) {
    cache.chat ??= new CHAT.Chat();
    const lines = [{ ms: 0, text: sample }, { ms: 1100, text: tr(s.english, 'I see them', 'Igen, látom') }];
    layer.width = w;
    layer.height = h;
    cache.chat.render(layer.getContext('2d'), w, h, { ...s, size: 40, showNext: true }, DATA.FONTS, t + 200, 1,
      CHAT.snapshot('Glowline', lines, true, t + 200));
    ctx.drawImage(layer, 0, 0);
    return;
  }
  const accent = CORE.accent(s);
  const progress = CORE.wordProgress(sample, 0, 2600, t);
  const base = { y: Math.floor(h / 2) - 44, alpha: 1 };
  if (i === 5) {
    const words = sample.split(/\s+/);
    const n = Math.min(progress.filter((p) => p >= 1).length, words.length - 1);
    const one = ENGINE.layout(DATA.FONTS[s.font], 70, s.weight, words[n], w);
    for (const sprite of one.words) ENGINE.draw(ctx, sprite, 70, base, accent || ENGINE.rainbow(at / 8000), [accent, 0.7]);
    return;
  }
  cache.line ??= ENGINE.layout(DATA.FONTS[s.font], 54, s.weight, sample, w);
  STYLE.drawStyled(ctx, cache.line, progress, i, base, accent, (at - born) / 1000);
}

type Painter = (at: number) => void;
const painters = new Set<Painter>();
let last = 0, frame = 0;
function loop(at: number) {
  frame = 0;
  if (at - last >= 33) {
    last = at;
    for (const paint of painters) paint(at);
  }
  if (painters.size && !frame) frame = requestAnimationFrame(loop);
}
/** Runs `paint` about 30 times a second until the returned function is called. */
export const animate = (paint: Painter) => {
  painters.add(paint);
  if (!frame) frame = requestAnimationFrame(loop);
  return () => {
    painters.delete(paint);
    if (!painters.size && frame) { cancelAnimationFrame(frame); frame = 0; }
  };
};
