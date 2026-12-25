// Colour tokens for the two themes. Squares go from empty (index 0) to full (index 4).
const BASE = {
  light: {
    mode: 'light',
    bg: '#F4F8F6',
    border: '#CFE0DB',
    text: '#0B1C1A',
    muted: '#56706B',
    squares: ['#E1ECE8', '#A9DDD2', '#4FBFAE', '#0E8F80', '#075E55'],
  },
  dark: {
    mode: 'dark',
    bg: '#08120F',
    border: '#18302B',
    text: '#EDF7F4',
    muted: '#86A39D',
    squares: ['#10211D', '#0B4740', '#0D7A6D', '#17B3A0', '#5FEBD6'],
  },
};

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

// Linear sRGB interpolation between two hex colours.
export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}

// n shades along the filled part of the scale (squares[1..4]), from least to most intense.
function shades(squares, n) {
  const stops = squares.slice(1);
  return Array.from({ length: n }, (_, i) => {
    const pos = (i / (n - 1)) * (stops.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(stops.length - 1, lo + 1);
    return mix(stops[lo], stops[hi], pos - lo);
  });
}

export function theme(mode, shadeCount = 7) {
  const t = { ...BASE[mode] };
  // Avatar shades ordered from darkest-looking to brightest-looking on this background,
  // so a bright pixel of the photo always maps to a bright-looking square.
  const s = shades(t.squares, shadeCount);
  t.avatar = mode === 'light' ? s.slice().reverse() : s;
  // Accent used for highlights (letters, HEAD, streak): the strongest square.
  t.accent = t.squares[4];
  t.accentMid = t.squares[3];
  t.mode = mode;
  return t;
}

export const MODES = ['light', 'dark'];
