// Simple game rules: who's in the family, the film library and the points.
import { FILMS } from './films.js';

export const PROFILES = [
  { id: 'Dad', parent: true, emoji: '🎅', color: 'var(--p-dad)' },
  { id: 'Mum', parent: true, emoji: '🤶', color: 'var(--p-mum)' },
  { id: 'Rosie', parent: false, emoji: '🦌', color: 'var(--p-rosie)' },
  { id: 'Meredith', parent: false, emoji: '🧝', color: 'var(--p-meredith)' },
];
export const PROFILE_IDS = PROFILES.map(p => p.id);
export const profileById = id => PROFILES.find(p => p.id === id);

export const POINTS = { feature: 10, short: 3, classic: 5, classicBefore: 1970, together: 2, pair: 1.5 };

// ── Dates ──
const pad = n => String(n).padStart(2, '0');
export function todayStr() {
  const o = sessionStorage.getItem('xmas-today');
  if (o) return o;
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function daysUntilChristmas() {
  const t = parse(todayStr());
  let x = new Date(t.getFullYear(), 11, 25);
  if (t > x) x = new Date(t.getFullYear() + 1, 11, 25);
  return Math.round((x - t) / 86400000);
}
export function christmasIsOver() {
  const t = parse(todayStr());
  return (t.getMonth() === 11 && t.getDate() >= 25) || t.getMonth() === 0;
}
export function prettyDate(s) {
  const diff = Math.round((parse(todayStr()) - parse(s)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

// ── Films ──
export const LIBRARY = new Map(FILMS.map(f => [f.id, f]));
export function isGrownUp(film, settings) {
  const o = settings.grownUp?.[film.id];
  return typeof o === 'boolean' ? o : !!film.grownUpDefault;
}
export function canSee(film, pid, settings) {
  return !isGrownUp(film, settings) || !!profileById(pid)?.parent;
}

// Points one person gets for one watch
export function pointsFor(film, viewers, settings) {
  const base = film.short ? POINTS.short : POINTS.feature;
  const classic = film.year < POINTS.classicBefore ? POINTS.classic : 0;
  const grown = isGrownUp(film, settings);
  const together = viewers.length === PROFILES.length && !grown;
  const pair = !together && viewers.length >= 2 && !grown; // two or three of you
  const mult = together ? POINTS.together : pair ? POINTS.pair : 1;
  return { pts: Math.round((base + classic) * mult), base, classic, together, pair };
}

export function sortedWatches(data) {
  return Object.entries(data.watches || {})
    .map(([id, w]) => ({ id, ...w }))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

// Totals: each person scores each film once (their first watch of it)
export function scoreboard(data, settings) {
  const res = Object.fromEntries(PROFILE_IDS.map(id => [id, { id, total: 0, films: 0 }]));
  const seen = new Set();
  for (const w of sortedWatches(data)) {
    const film = LIBRARY.get(w.filmId);
    if (!film) continue;
    const { pts } = pointsFor(film, w.viewers, settings);
    for (const v of w.viewers) {
      const k = `${v}|${w.filmId}`;
      if (seen.has(k) || !res[v]) continue;
      seen.add(k);
      res[v].total += pts;
      res[v].films += 1;
    }
  }
  return Object.values(res).sort((a, b) => b.total - a.total);
}
export function leaders(board) {
  if (!board.length || board[0].total === 0) return [];
  return board.filter(r => r.total === board[0].total).map(r => r.id);
}
