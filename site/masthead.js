// The masthead's picture answers the pointer: contour lines light up in the
// uncharted ground around it, and fade as it leaves. styles.css (.survey) holds
// the picture; this only says where the light is (--x, --y) and how strong it
// is (--lit), so without this file the picture is simply still.
//
// Nothing moves for a reader who asks for reduced motion, on a touch screen, or
// where the picture is too small to have a layer to light. The one movement
// nobody asked for, the light that crosses once on arrival, ends inside the
// five seconds WCAG 2.2.2 allows, and the pointer takes over from it at once.
const survey = document.querySelector('.survey');
const allowed = matchMedia('(min-width: 68rem) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

const CROSSING = 4200; // ms
const FOLLOW = 260; // ms for the light to close most of the gap to the pointer
const FADE = 520;

const light = { x: 0, y: 0, lit: 0 };
let pointer = null; // where the pointer last was in the window, or null when it has left
let aim = null; // the same on the picture, or null when it is off it
let crossing = null; // when the arrival light set out, or null
let last = 0;
let frame = 0;

function draw() {
  survey.style.setProperty('--x', `${light.x.toFixed(1)}px`);
  survey.style.setProperty('--y', `${light.y.toFixed(1)}px`);
  survey.style.setProperty('--lit', light.lit.toFixed(3));
}

function step(now) {
  frame = 0;
  // A frame can carry a time just before the event that asked for it.
  const dt = Math.min(Math.max(now - last, 0), 50);
  last = now;
  let still = false;
  if (crossing !== null) {
    const t = Math.min(Math.max((now - crossing) / CROSSING, 0), 1);
    const eased = t * t * (3 - 2 * t);
    light.x = survey.clientWidth * (0.02 + 0.6 * eased);
    light.y = survey.clientHeight * (0.7 - 0.25 * eased);
    light.lit = Math.sin(Math.PI * t);
    if (t === 1) crossing = null;
  } else {
    // The same ease whatever the frame rate.
    const near = 1 - Math.exp(-dt / FOLLOW);
    if (aim) {
      light.x += (aim.x - light.x) * near;
      light.y += (aim.y - light.y) * near;
    }
    light.lit += ((aim ? 1 : 0) - light.lit) * (1 - Math.exp(-dt / FADE));
    still = aim ? Math.hypot(aim.x - light.x, aim.y - light.y) < 0.3 && light.lit > 0.995 : light.lit < 0.004;
    if (still && !aim) light.lit = 0;
  }
  draw();
  if (!still) frame = requestAnimationFrame(step);
}

function start() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(step);
}

function follow(e) {
  if (e.pointerType === 'touch') return;
  pointer = { x: e.clientX, y: e.clientY };
  track();
}
// Also on scroll, which moves the picture under a pointer that is still.
function track() {
  if (!pointer || !allowed.matches) return;
  const box = survey.getBoundingClientRect();
  if (pointer.y < box.top || pointer.y >= box.bottom) {
    if (aim) fade();
    return;
  }
  crossing = null;
  const at = { x: pointer.x - box.left, y: pointer.y - box.top };
  // Coming back after the light has gone out: it comes up where the pointer
  // is, rather than crossing the picture to reach it.
  if (!aim && light.lit < 0.05) Object.assign(light, at);
  aim = at;
  start();
}
function fade() {
  aim = null;
  if (light.lit > 0) start();
}

if (survey) {
  addEventListener('pointermove', follow, { passive: true });
  // A wheel says where the pointer is too, so the light finds one that has not
  // moved since the page loaded.
  addEventListener('wheel', follow, { passive: true });
  addEventListener('scroll', track, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = null;
    fade();
  });
  allowed.addEventListener('change', () => {
    if (allowed.matches) return;
    aim = crossing = null;
    light.lit = 0;
    draw();
  });
  // Only for a reader arriving at the top; a link to an entry goes past it.
  if (allowed.matches && !location.hash && scrollY < 40 && document.visibilityState === 'visible') {
    crossing = performance.now();
    start();
  }
}
