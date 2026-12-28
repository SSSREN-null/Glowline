// Draws the desktop lyrics.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let scene = new SCENE.Scene();
let state = null;
let level = 0;
let drawn = 0;

function frame(at) {
  requestAnimationFrame(frame);
  if (!state || state.hidden) return;
  // React owns the complete surface in big mode. Never resize or erase a second
  // full-display canvas on each animation frame.
  const big = state.settings.big && state.lines.length > 0;
  if (canvas.hidden !== big) {
    canvas.hidden = big;
    canvas.style.display = big ? 'none' : 'block';
    if (big) canvas.width = canvas.height = 1;
    drawn = 0;
  }
  if (big) return;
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
  const since = state.playing ? Date.now() - state.updatedAt : 0;
  const now = state.position + since + (state.correction * Math.min(since, 1000)) / 1000 - state.settings.shift;
  scene.frame(ctx, width, height, { ...state, now, level });
}

glow.onState((next) => { state = next; });
glow.onLevel((value) => { level = value; });
Promise.allSettled([...document.fonts].map((f) => f.load())).then(async () => {
  scene = new SCENE.Scene();
  state = state || await glow.state();
  requestAnimationFrame(frame);
});
