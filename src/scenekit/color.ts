/**
 * Colour words and hex strings from a model or a user -> `#rrggbb`.
 * Wall colours are given as interior paint, so words map to paint-like tones (soft, not neon).
 */
const WORDS: Readonly<Record<string, string>> = {
  white: '#f5f3ee',
  offwhite: '#f1ede4',
  cream: '#f0e6cc',
  beige: '#e4d6bd',
  grey: '#c9c9c6',
  gray: '#c9c9c6',
  charcoal: '#4a4d52',
  black: '#2b2b2e',
  red: '#d9534f',
  coral: '#f08a6c',
  orange: '#f2a15a',
  peach: '#f6c7a4',
  yellow: '#f6dc6a',
  gold: '#d9b45a',
  lime: '#bfdc6a',
  green: '#8cc58f',
  mint: '#b8e2c8',
  sage: '#a9c4a3',
  olive: '#9aa46a',
  teal: '#6fb7b0',
  turquoise: '#6fcfc8',
  cyan: '#8ed8e8',
  blue: '#7fb2e0',
  skyblue: '#a7d0ee',
  lightblue: '#a7d0ee',
  navy: '#31466e',
  indigo: '#5b5fa8',
  purple: '#a58ad0',
  lavender: '#cdbfe8',
  violet: '#9a7fd0',
  pink: '#f3b6c8',
  rose: '#e9a3b3',
  magenta: '#d86aa8',
  brown: '#a98467',
  terracotta: '#d38a6a',
  tan: '#d6b58c',
  pastel: '#f0e4ee',
};

const HEX = /^#?([0-9a-f]{6})$/i;
const HEX3 = /^#?([0-9a-f]{3})$/i;

/** Returns `#rrggbb`, or null when the text is not a colour this module knows. */
export function parseColor(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const t = input.trim().toLowerCase();
  if (!t) return null;
  const m = HEX.exec(t);
  if (m) return `#${(m[1] as string).toLowerCase()}`;
  const s = HEX3.exec(t);
  if (s) return `#${(s[1] as string).split('').map((ch) => ch + ch).join('')}`;
  const words = t.replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  const joined = words.join('');
  if (WORDS[joined]) return WORDS[joined] as string;
  // "light blue", "warm yellow", "bright orange": use the last colour word, lightened or deepened by the adjective
  for (let i = words.length - 1; i >= 0; i--) {
    const base = WORDS[words[i] as string];
    if (!base) continue;
    const adj = words.slice(0, i).join(' ');
    if (/dark|deep/.test(adj)) return shade(base, -0.22);
    if (/light|pale|soft|pastel/.test(adj)) return shade(base, 0.25);
    return base;
  }
  return null;
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)))));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
