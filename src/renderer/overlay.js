// Draws the desktop lyrics only while the canvas is actually needed.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let scene = new SCENE.Scene();
let state = null;
let level = 0, sampled = 0;
let drawn = 0, pending = 0, ready = false;

function wake() {
  if (!ready || !state) return;
  const big = CORE.isBigScreen(state);
  if (canvas.hidden !== big) {
    canvas.hidden = big;
    canvas.style.display = big ? 'none' : 'block';
    if (big) canvas.width = canvas.height = 1;
    drawn = 0;
  }
  if (state.hidden || big) {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    return;
  }
  if (!pending) pending = requestAnimationFrame(frame);
}

function frame(at) {
  pending = 0;
  if (!state || state.hidden || CORE.isBigScreen(state)) return;
  pending = requestAnimationFrame(frame);
  const wait = !state.playing || !state.lines.length ? 80 : state.settings.eco ? 32 : 0;
  if (at - drawn < wait) return;
  drawn = at;
  const width = Math.round(innerWidth * devicePixelRatio);
  const height = Math.round(innerHeight * devicePixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  canvas.style.opacity = state.settings.opacity / 100;
  const now = CORE.playbackPosition(state, Date.now()) - state.settings.shift;
  scene.frame(ctx, width, height, { ...state, now, level: at - sampled < 450 ? level : 0 });
}

glow.onState(next => { state = next; wake(); });
glow.onLevel(value => { level = value; sampled = performance.now(); });
Promise.allSettled([...document.fonts].map(f => f.load())).then(async () => {
  scene = new SCENE.Scene();
  const first = state || await glow.state();
  state ??= first;
  ready = true;
  wake();
});
