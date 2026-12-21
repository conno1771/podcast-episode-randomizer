import { h } from './dom.js';
import { randomItem, shuffle } from './random.js';
import { hash, strands, wavePath } from './waves.js';

const gap = 16;
const viewport = document.querySelector('#reel');
const track = document.querySelector('#track');
const wide = matchMedia('(min-width: 700px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let items = [];
let mode = 'empty'; // empty, drift, spin or landed
let animation = null;
let frame = 0;
let winnerIndex = -1;
let onScreen = true;

export const reelMode = () => mode;

const cardWidth = () => (wide.matches ? 236 : 232);
const step = () => cardWidth() + gap;
const centred = (index) => viewport.clientWidth / 2 - (index * step() + cardWidth() / 2);
const moveTo = (x) => (track.style.transform = `translateX(${x}px)`);

function wave(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 72');
  svg.setAttribute('preserveAspectRatio', 'none');
  strands.forEach((opacity, k) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', wavePath(hash(id), k));
    path.setAttribute('opacity', opacity);
    svg.append(path);
  });
  return svg;
}

function draw() {
  track.replaceChildren(
    ...items.map(({ show, episode }, index) =>
      h(
        'div',
        { className: `card shade${index % 3}` },
        h('span', {}, episode.number === undefined ? show.name : `Episode ${episode.number}`),
        h('strong', {}, episode.title),
        wave(episode.id)
      )
    )
  );
}

function stop() {
  animation?.cancel();
  animation = null;
  cancelAnimationFrame(frame);
}

export function clearReel() {
  stop();
  items = [];
  mode = 'empty';
  draw();
}

/** Twelve random cards drifting left in a loop. */
export function drift(pool) {
  const shuffled = shuffle(pool);
  const lap = Array.from({ length: 12 }, (_, i) => shuffled[i % shuffled.length]);
  const copies = Math.ceil(viewport.clientWidth / (12 * step())) + 1;
  items = Array.from({ length: copies }, () => lap).flat();
  mode = 'drift';
  draw();
  moveTo(0);
  startDrift();
}

function startDrift() {
  stop();
  if (reduced.matches) return;
  animation = track.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-12 * step()}px)` }], {
    duration: 70000,
    iterations: Infinity,
  });
  if (!onScreen) animation.pause();
}

/** Spins to the winner. Resolves to false if something else took over the reel first. */
export async function spin(pool, winner) {
  const offset = -new DOMMatrix(getComputedStyle(track).transform).m41;
  const visible = Math.ceil(viewport.clientWidth / step());
  const others = pool.filter((item) => item.episode.id !== winner.episode.id);
  const filler = (count) => Array.from({ length: count }, () => (others.length ? randomItem(others) : winner));

  // Start from the cards on screen, on a multiple of three so they keep their shades.
  const first = Math.max(0, Math.floor(offset / step()));
  const start = first - (first % 3);
  const head = items.slice(start, first + visible + 1);
  items = [...head, ...filler(30), winner, ...filler(Math.max(6, visible))];
  winnerIndex = head.length + 30;

  stop();
  mode = 'spin';
  draw();
  moveTo(centred(winnerIndex));

  if (!reduced.matches) {
    animation = track.animate(
      [{ transform: `translateX(${start * step() - offset}px)` }, { transform: `translateX(${centred(winnerIndex)}px)` }],
      { duration: 2900, easing: 'cubic-bezier(0.16, 0.72, 0.12, 1)' }
    );
    try {
      await animation.finished;
    } catch {
      return false; // cancelled
    }
  }

  mode = 'landed';
  moveTo(centred(winnerIndex));
  const card = track.children[winnerIndex];
  card.classList.add('winner');
  navigator.vibrate?.(15); // Android only, iPhones ignore it
  flow(card, hash(winner.episode.id));
  return true;
}

/** Keeps the winner's wave moving while it can be seen. */
function flow(card, seed) {
  const paths = [...card.querySelectorAll('path')];
  let t = 0;
  let last = performance.now();
  const tick = (now) => {
    if (onScreen && !reduced.matches) {
      // Capped, so the wave carries on from where it was after a pause.
      t += Math.min(Math.max(now - last, 0) / 1000, 0.1);
      paths.forEach((path, k) => path.setAttribute('d', wavePath(seed, k, t)));
    }
    last = now;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  if (mode !== 'drift') return;
  if (onScreen) animation?.play();
  else animation?.pause();
}).observe(viewport);

addEventListener('resize', () => mode === 'landed' && moveTo(centred(winnerIndex)));
wide.addEventListener('change', () => mode === 'drift' && startDrift());
reduced.addEventListener('change', () => mode === 'drift' && startDrift());
