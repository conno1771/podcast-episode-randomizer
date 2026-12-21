export const strands = [0.75, 0.55, 0.42, 0.3, 0.22]; // opacity of each strand

/** FNV-1a hash, so each episode always gets the same wave. */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Path for strand k in a 200 by 72 box, t seconds after landing. */
export function wavePath(h, k, t = 0) {
  const f = 1.5 + (h % 4) * 0.25;
  const ph = ((h >>> 4) % 63) / 10;
  const gap = 0.5 + ((h >>> 10) % 5) * 0.25;
  const amp = 1 + 0.28 * Math.sin(Math.PI * Math.min(t / 1.6, 1));
  let path = '';
  for (let x = 0; x <= 200; x += 4) {
    const u = x / 200;
    const env = 0.3 + 0.7 * Math.sin(Math.PI * u) ** 2;
    const angle = 2 * Math.PI * u * (f + 0.22 * k) + ph + k * gap - t * (1.1 + 0.28 * k);
    path += `${x ? 'L' : 'M'}${x} ${(36 + (27 - 3.5 * k) * amp * env * Math.sin(angle)).toFixed(2)}`;
  }
  return path;
}
