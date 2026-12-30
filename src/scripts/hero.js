const hero = document.querySelector('.hero');
const canvas = hero?.querySelector('canvas');
const word = hero?.querySelector('h1');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let visible = false;
const active = () => visible && !document.hidden && !calm.matches;

function start({ createSea, footsteps }) {
  // The CSS reflection stays in place on devices that would render WebGL in software.
  const sea = createSea(canvas, { acceleratedOnly: true });
  if (!sea) return;
  let frame = 0, clock = 0, last = 0, resolution = 1, slow = 0, frames = 0;
  let width = 0, height = 0;

  // Keep the title as live text. Only the water needs a pixel budget.
  function fit() {
    const box = hero.getBoundingClientRect();
    const scale = resolution * Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(650000 / (box.width * box.height)));
    const w = Math.round(box.width * scale), h = Math.round(box.height * scale);
    if (width === w && height === h) return;
    canvas.width = width = w;
    canvas.height = height = h;
    const style = getComputedStyle(word);
    const size = parseFloat(style.fontSize);
    const range = document.createRange();
    range.selectNodeContents(word);
    const text = range.getBoundingClientRect();
    const line = word.getBoundingClientRect().bottom - box.top - size * .1335;
    sea.state.horizon = 1 - line / box.height;
    sea.setLight(c => {
      c.scale(scale, scale);
      c.font = `700 ${size}px "Gentium Book Plus"`;
      c.letterSpacing = style.letterSpacing;
      c.fillText(word.textContent, text.left - box.left, line);
    });
    sea.render(clock);
  }
  const walk = () => { sea.state.steps = footsteps(clock + .15, 9, .42); };
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const gap = now - last;
    if (last && gap < 32) return; // Calm water only needs about 30 frames a second.
    if (last) clock += Math.min(100, gap) / 1000;
    last = now;
    if (gap > 50) slow++;
    if (++frames === 24) {
      if (slow > 6 && resolution > .6) { resolution *= .75; fit(); }
      frames = slow = 0;
    }
    sea.render(clock);
    if (frames === 2) canvas.classList.add('lit');
  }
  function run() {
    if (active() && !frame) {
      last = 0;
      fit();
      frame = requestAnimationFrame(tick);
    } else if (!active() && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (calm.matches) canvas.classList.remove('lit');
  }

  walk();
  run();
  const resize = new ResizeObserver(() => { if (active()) fit(); });
  resize.observe(hero);
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    canvas.remove();
    update = () => {};
  });

  // Touch the water and it answers.
  hero.addEventListener('pointerdown', e => {
    if (!active() || e.target.closest('a, button')) return;
    const box = hero.getBoundingClientRect();
    const down = sea.state.horizon - (1 - (e.clientY - box.top) / box.height);
    if (down < .02) return;
    const z = .5 / down;
    const x = ((e.clientX - box.left) / box.width - .5) * (box.width / box.height) * z;
    sea.state.steps = [...sea.state.steps.slice(-10), { x, z, at: clock, strength: 1.2 }];
  });
  for (const type of ['pointerenter', 'focus']) hero.querySelector('.button').addEventListener(type, walk);
  return run;
}

// Wait for the actual title font and idle time before loading the shader. Recheck
// visibility after each asynchronous step if the reader has already scrolled.
let loading = false;
let update = async function prepare() {
  if (!active() || loading) return;
  loading = true;
  try {
    await document.fonts.load('700 100px "Gentium Book Plus"');
    await new Promise(resolve => {
      if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 1500 });
      else setTimeout(resolve, 400);
    });
    if (!active()) return;
    const module = await import('./sea.js');
    if (active()) update = start(module) || (() => {});
  } catch {
    // A lost context or blocked module must leave the static scene readable.
    update = () => {};
  } finally {
    loading = false;
  }
};

if (canvas && word) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => update());
  calm.addEventListener('change', () => update());
}
