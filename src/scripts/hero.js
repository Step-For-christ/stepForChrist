import { createSea, footsteps } from './sea.js';

const hero = document.querySelector('.hero');
const canvas = hero?.querySelector('canvas');
const word = hero?.querySelector('h1');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function start() {
  const sea = createSea(canvas, { path: 1 });
  if (!sea) return;
  let sharp = Math.min(devicePixelRatio || 1, innerWidth > 900 ? 1.25 : 1.6);
  let visible = true, frame = 0, clock = 0, last = 0, slow = 0, counted = 0;

  // The heading stays real text. The water reflects the same word from the same spot.
  function fit() {
    const box = hero.getBoundingClientRect();
    canvas.width = Math.round(box.width * sharp);
    canvas.height = Math.round(box.height * sharp);
    const style = getComputedStyle(word);
    const size = parseFloat(style.fontSize);
    const range = document.createRange();
    range.selectNodeContents(word);
    const text = range.getBoundingClientRect();
    const line = word.getBoundingClientRect().bottom - box.top - size * .1335;
    sea.state.horizon = 1 - line / box.height;
    sea.state.center = .5;
    sea.setLight(c => {
      c.scale(sharp, sharp);
      c.font = `700 ${size}px "Gentium Book Plus"`;
      c.letterSpacing = style.letterSpacing;
      c.fillText('Come.', text.left - box.left, line);
    });
    draw(); // a new size wipes the canvas to black, so never wait for the next tick
  }
  const draw = () => sea.render(clock, { glow: calm.matches ? 1 : Math.min(1, .25 + clock * .7) });
  const walk = () => { sea.state.steps = footsteps(clock + .15, 9, .42); };

  function tick(now) {
    const gap = Math.min(100, now - (last || now));
    last = now;
    clock += gap / 1000;
    draw();
    // Drop the resolution a little if this device is struggling.
    if (gap && ++counted > 20) {
      slow += gap;
      if (counted === 60) {
        if (slow / 40 > 24 && sharp > .6) { sharp *= .72; fit(); }
        counted = slow = 0;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function run() {
    const go = visible && !document.hidden && !calm.matches;
    if (go && !frame) { last = 0; frame = requestAnimationFrame(tick); }
    if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
  }

  if (calm.matches) { clock = 2.7; sea.state.steps = footsteps(0, 9, .5); }
  else walk();
  fit();
  run();
  // The canvas is solid black until its first frames reach the screen. The painted sunrise shows until then.
  let wait = 4;
  requestAnimationFrame(function reveal() { if (--wait) requestAnimationFrame(reveal); else canvas.classList.add('lit'); });
  new ResizeObserver(fit).observe(hero);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(hero);
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', () => { run(); draw(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; run(); canvas.remove(); });

  // Touch the water and it answers.
  hero.addEventListener('pointerdown', e => {
    if (calm.matches || e.target.closest('a, button')) return;
    const box = hero.getBoundingClientRect();
    const down = sea.state.horizon - (1 - (e.clientY - box.top) / box.height);
    if (down < .02) return;
    const z = .5 / down;
    const x = ((e.clientX - box.left) / box.width - .5) * (box.width / box.height) * z;
    sea.state.steps = [...sea.state.steps.slice(-10), { x, z, at: clock, strength: 1.2 }];
  });
  for (const type of ['pointerenter', 'focus']) hero.querySelector('.button').addEventListener(type, walk);
}

if (canvas) document.fonts.load('700 100px "Gentium Book Plus"').then(start, () => {});
