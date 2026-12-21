const white = '#ffffff';

// id, name, background, background in dark theme, light/medium/dark cards, highlight, text on highlight
export const palettes = Object.fromEntries(
  [
    ['light', 'Light mode', '#e8eae7', '#e8eae7', '#ffffff', '#d6dad5', '#c3c9c2', '#1d5fe0', '#ffffff'],
    ['dark', 'Dark mode', '#0e0f11', '#0e0f11', '#42464c', '#303338', '#202226', '#f2f3f5', '#0e0f11'],
    ['forest', 'Forest', '#063a25', '#003520', '#357d59', '#266446', '#1c4c35', '#d3f36b', '#0b2a1c'],
    ['ocean', 'Ocean', '#023251', '#002d4b', '#3176a3', '#205c84', '#174463', '#7fe6de', '#062536'],
    ['plum', 'Plum', '#341242', '#2f0d3c', '#9259a9', '#6b3d7f', '#462454', '#ffb3d1', '#2b1136'],
    ['cherry', 'Cherry', '#6d031f', '#67001a', '#c34157', '#a42c40', '#821e2f', '#ffd3b0', '#4a0a17'],
    ['cocoa', 'Cocoa', '#3f2213', '#3a1d0e', '#93664d', '#724b36', '#513223', '#ffc878', '#321c11'],
    ['graphite', 'Graphite', '#1c1f24', '#181b1f', '#6a717a', '#4a4f56', '#2c2f34', '#ffa477', '#23130a'],
    ['terracotta', 'Terracotta', '#752200', '#6f1c00', '#b15936', '#9e4823', '#8a360e', '#bfe6ff', '#3a1407'],
    ['lavender', 'Lavender', '#dcd1f4', '#dcd1f4', '#f0ebfc', '#cbbaee', '#bda7e8', '#5b2fc4', '#ffffff'],
  ].map(([id, name, bg, bgDark, card1, card2, card3, highlight, onHighlight]) => [
    id,
    { name, bg, bgDark, card1, card2, card3, highlight, onHighlight },
  ])
);

// The two light palettes need dark text, and their own button colours.
const heroText = { light: '#17191c', lavender: '#2a1458' };
const lightButton = { light: '#17191c', lavender: '#4a2aa3' };

function mix(a, b, share) {
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  const mixed = [1, 3, 5].map((i) => Math.round(channel(a, i) * share + channel(b, i) * (1 - share)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** CSS properties for a palette. `systemDark` is the device's setting. */
export function themeVars(id, systemDark) {
  const p = palettes[id];
  const dark = id === 'dark' || (systemDark && id !== 'light');
  const bg = dark ? p.bgDark : p.bg;
  return {
    'color-scheme': dark ? 'dark' : 'light',
    '--bg': bg,
    '--text': heroText[id] ?? white,
    '--card1': p.card1,
    '--card2': p.card2,
    '--card3': p.card3,
    '--highlight': p.highlight,
    '--on-highlight': p.onHighlight,
    '--surface': dark ? mix(bg, '#101113', 0.12) : mix(bg, white, 0.04),
    '--field': dark ? mix(bg, '#212327', 0.12) : white,
    '--line': dark ? '#3a3d42' : '#d5d8dc',
    '--ink': dark ? '#f1f2f4' : '#17191c',
    '--muted': dark ? '#b4b9c0' : '#565b62',
    '--danger': dark ? '#ff9d94' : '#b3261e',
    '--button': dark ? p.highlight : (lightButton[id] ?? bg),
    '--on-button': dark ? p.onHighlight : white,
  };
}
