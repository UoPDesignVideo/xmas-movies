import { createStore } from './store.js';
import { TYPES } from './films.js';
import { POSTERS } from './posters.js';
import { WATCH } from './watch.js';
import { META } from './meta.js';
import {
  PROFILES, PROFILE_IDS, profileById, POINTS, todayStr, daysUntilChristmas, christmasIsOver, prettyDate,
  LIBRARY, isGrownUp, canSee, pointsFor, sortedWatches, scoreboard, leaders,
} from './logic.js';
import { esc, $, $$, openSheet, closeAllSheets, toast, confirmSheet, confetti, fanfare, drumroll, icon, pref, setPref, haptic, sha256 } from './ui.js';

const store = createStore();
const S = { data: null, settings: { grownUp: {}, pins: {} }, profile: pref('profile', null), q: '', shuffle: 0, f: { unseen: false, ours: false, quick: false, kids: false, type: '' } };

// ?today=2025-12-10 pretends it's that date (for testing)
const qp = new URLSearchParams(location.search);
if (qp.has('today')) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(qp.get('today'))) sessionStorage.setItem('xmas-today', qp.get('today'));
  else sessionStorage.removeItem('xmas-today');
}

const me = () => profileById(S.profile);
const isParent = () => !!me()?.parent;
const vis = f => !!f && canSee(f, S.profile, S.settings);
const visibleFilms = () => [...LIBRARY.values()].filter(vis);
const av = (pid, size = '') => { const p = profileById(pid); return `<span class="av ${size}" style="--c:${p.color}" role="img" aria-label="${p.id}">${p.emoji}</span>`; };
const watchesOf = id => sortedWatches(S.data).filter(w => w.filmId === id);
const isMissing = id => !!S.settings.missing?.[id];
const missingFilms = () => Object.entries(S.settings.missing || {}).filter(([id, v]) => v && vis(LIBRARY.get(id))).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).map(([id]) => LIBRARY.get(id));
const watchedBy = id => [...new Set(watchesOf(id).flatMap(w => w.viewers))];
const isWatched = id => watchesOf(id).length > 0;
const typeNames = f => f.types.map(t => TYPES[t]).join(' · ');
const reviewsOf = id => Object.values(S.data.reviews || {}).filter(r => r.filmId === id).sort((a, b) => b.at - a.at);
const avgStars = id => { const r = reviewsOf(id); return r.length ? r.reduce((a, x) => a + x.stars, 0) / r.length : 0; };
const stars = (n, cls = '') => `<span class="stars ${cls}" role="img" aria-label="${Math.round(n * 10) / 10} out of 5 stars">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= Math.round(n) ? 'on' : ''}">★</span>`).join('')}</span>`;
const rulesPanel = () => `<details class="rules" ${S.rulesOpen ? 'open' : ''}>
  <summary class="rules-toggle"><span class="rules-ico">ℹ︎</span><span><b>How it works</b><span class="rules-teaser"> · points, bonuses &amp; prizes</span></span>${icon('chevron')}</summary>
  <div class="rules-track">
    <div class="rule"><span class="rule-ico">🎬</span><b>${POINTS.feature} points</b><span>for every film you watch (shorts ${POINTS.short})</span></div>
    <div class="rule"><span class="rule-ico">🎩</span><b>+${POINTS.classic} bonus</b><span>for old-time classics made before ${POINTS.classicBefore}</span></div>
    <div class="rule"><span class="rule-ico">👪</span><b>Double points</b><span>when all four of you watch together</span></div>
    <div class="rule"><span class="rule-ico">👫</span><b>1½ × points</b><span>when two or three of you watch together</span></div>
    <div class="rule"><span class="rule-ico">⭐</span><b>Review it</b><span>give every film you watch 1–5 stars</span></div>
    <div class="rule rule--prize"><span class="rule-ico">🏆</span><b>Win £20!</b><span><strong>1st:</strong> £20 gift card, the Golden Remote and picks the Boxing Day film · <strong>2nd:</strong> £10 gift card</span></div>
  </div>
</details>`;
// UK certificate and running time (from TMDB)
const certOf = f => META[f.id]?.c || '';
const runOf = f => META[f.id]?.run || 0;
const fmtRun = m => !m ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
const certBadge = f => certOf(f) ? `<span class="cert cert--${certOf(f)}" title="UK certificate">${certOf(f)}</span>` : '';
const runTag = f => runOf(f) ? `<span>${fmtRun(runOf(f))}</span>` : '';
const UNDO_MS = 10 * 60 * 1000; // you can undo your own log for 10 minutes
const canDelete = w => isParent() || (w.createdBy === S.profile && Date.now() - (w.createdAt || 0) < UNDO_MS);
// Place by points (people on the same points share a place)
const placeOf = (board, total) => total > 0 ? 1 + new Set(board.filter(r => r.total > total).map(r => r.total)).size : 0;
const prizeBadge = place => place === 1 ? '<span class="prize-tag prize-tag--1">🥇 £20</span>' : place === 2 ? '<span class="prize-tag prize-tag--2">🥈 £10</span>' : '';

// ───────── Where to watch ─────────
const SERVICES = {
  netflix: { name: 'Netflix', url: t => `https://www.netflix.com/search?q=${encodeURIComponent(t)}` },
  prime: { name: 'Prime Video', url: t => `https://www.amazon.co.uk/s?k=${encodeURIComponent(t)}&i=instant-video` },
  disney: { name: 'Disney+', url: t => `https://www.disneyplus.com/search?q=${encodeURIComponent(t)}` },
};
const servicesFor = f => WATCH[f.id]?.s || [];
function whereToWatch(f) {
  const w = WATCH[f.id] || {};
  const on = servicesFor(f);
  return `<section class="where" id="where">
    <p class="label">Where to watch</p>
    <a class="svc svc--plex svc--plex-top" href="https://app.plex.tv/desktop/#!/search?pivot=top&query=${encodeURIComponent(f.title)}" target="_blank" rel="noopener">${icon('play')}<span>Watch on Plex</span></a>
    ${on.length ? `<div class="svc-row">${on.map(k => `<a class="svc svc--${k}" href="${SERVICES[k].url(f.title)}" target="_blank" rel="noopener">${icon('play')}<span><small>Included with</small>${SERVICES[k].name}</span></a>`).join('')}</div>`
      : `<p class="muted small where-none">Not on Netflix, Prime Video or Disney+ at the moment.</p>`}
    <div class="svc-row svc-row--more">
      ${!on.includes('prime') && w.rent ? `<a class="svc svc--rent" href="${SERVICES.prime.url(f.title)}" target="_blank" rel="noopener">${icon('play')}<span><small>Rent or buy on</small>Amazon</span></a>` : ''}
      ${w.id ? `<a class="svc svc--more" href="https://www.themoviedb.org/movie/${w.id}/watch?locale=GB" target="_blank" rel="noopener">${icon('search')}<span><small>See</small>All options</span></a>` : ''}
    </div>
  </section>`;
}
const serviceChips = f => servicesFor(f).map(k => `<span class="svc-chip svc-chip--${k}">${SERVICES[k].name}</span>`).join('');
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// Seeded shuffle so "today's picks" stay the same all day
function seededShuffle(list, seed) {
  let h = hash(seed) || 1;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ───────── Posters (generated) ─────────
const GLYPHS = { C: '✦', F: '❄', A: '★', M: '✺', R: '♥', X: '✷' };
function poster(f, size = '') {
  const h = hash(f.title + f.year) % 360;
  const long = f.title.length > 22 ? 'p-title--long' : f.title.length > 13 ? 'p-title--mid' : '';
  const img = POSTERS[f.id];
  const res = size === 'poster--hero' ? 'w500' : size === 'poster--mini' ? 'w92' : 'w342';
  return `<div class="poster ${size} ${f.bw ? 'poster--bw' : ''}" style="--h:${h}" aria-hidden="true">
    ${img ? `<img class="p-img" src="https://image.tmdb.org/t/p/${res}${img}" alt="" loading="${size ? 'eager' : 'lazy'}" decoding="async" onerror="this.remove()">` : ''}
    <span class="p-glyph">${GLYPHS[f.types[0]] || '✦'}</span>
    <span class="p-kicker">${f.short ? 'Short' : TYPES[f.types[0]] || 'Film'}</span>
    <span class="p-title ${long}">${esc(f.title)}</span>
    <span class="p-year">${f.year}${f.note ? ` · ${esc(f.note)}` : ''}</span>
  </div>`;
}
function tile(f) {
  const who = watchedBy(f.id);
  return `<button class="tile" data-act="film" data-id="${f.id}" aria-label="${esc(f.title)} (${f.year})${who.length ? ', watched' : ''}">
    ${poster(f)}
    ${who.length ? `<span class="tile-seen">${icon('check')}</span><span class="tile-who">${who.map(v => av(v, 'av--xs')).join('')}</span>` : ''}
    <span class="tile-tags">${isMissing(f.id) ? '<span class="tile-missing">Can’t find</span>' : ''}${isParent() && isGrownUp(f, S.settings) ? '<span class="tile-flag">18</span>' : ''}${f.year < POINTS.classicBefore && !f.short ? `<span class="tile-classic">+${POINTS.classic}</span>` : ''}${reviewsOf(f.id).length ? `<span class="tile-rating">★ ${(Math.round(avgStars(f.id) * 10) / 10).toFixed(1)}</span>` : ''}</span>
  </button>`;
}
function row(title, films, { id = '', sub = '' } = {}) {
  if (!films.length) return '';
  return `<section class="row" ${id ? `id="${id}"` : ''}>
    <div class="row-head"><h2 class="row-title">${title}</h2>${sub ? `<span class="row-sub">${sub}</span>` : ''}
      <div class="row-arrows"><button class="arrow" data-scroll="-1" aria-label="Scroll left">${icon('back')}</button><button class="arrow" data-scroll="1" aria-label="Scroll right">${icon('chevron')}</button></div></div>
    <div class="row-track">${films.map(tile).join('')}</div>
  </section>`;
}

// ───────── Top of the bill + awards ─────────
const one = n => (Math.round(n * 10) / 10).toFixed(1);
const rated = () => visibleFilms().map(f => ({ f, a: avgStars(f.id), c: reviewsOf(f.id).length }))
  .filter(x => x.c).sort((a, b) => b.a - a.a || b.c - a.c);
function marquee() {
  const R = rated(), t = R[0];
  const head = `<div class="row-head"><h2 class="row-title">Top of the bill</h2><span class="row-sub">The family’s highest rated</span></div>`;
  if (!t) return `<section class="row tob">${head}<div class="tob-card tob-card--empty"><p class="tob-empty"><span class="pill">Coming soon</span><span>Review a film after you watch it and the family’s favourite lands here.</span></p></div></section>`;
  const img = POSTERS[t.f.id];
  return `<section class="row tob">${head}
    <div class="tob-card" style="--h:${hash(t.f.title + t.f.year) % 360}">
      ${img ? `<img class="tob-bgimg" src="https://image.tmdb.org/t/p/w342${img}" alt="" aria-hidden="true" onerror="this.remove()">` : ''}
      <button class="tob-main" data-act="film" data-id="${t.f.id}">
        ${poster(t.f, 'poster--sheet')}
        <span class="tob-copy">
          <span class="pill">#1 in the family</span>
          <span class="tob-title">${esc(t.f.title)}</span>
          <span class="tob-score"><b>${one(t.a)}</b>${stars(t.a)}<span class="muted">${t.c} review${t.c > 1 ? 's' : ''}</span></span>
          <span class="tob-meta">${t.f.year} · ${t.f.short ? 'Short' : typeNames(t.f)}</span>
        </span>
      </button>
      ${R.length > 1 ? `<ol class="tob-list">${R.slice(1, 4).map((r, i) => `<li><button data-act="film" data-id="${r.f.id}">
        <span class="tob-n" aria-hidden="true">${i + 2}</span>
        <span><span class="tob-t">${esc(r.f.title)}</span><span class="tob-s">${stars(r.a, 'stars--sm')} ${one(r.a)}</span></span></button></li>`).join('')}</ol>` : ''}
    </div></section>`;
}
function awardList() {
  const revs = Object.values(S.data.reviews || {}).filter(r => vis(LIBRARY.get(r.filmId)) && PROFILE_IDS.includes(r.person));
  const A = [];
  const P = PROFILE_IDS.map(id => { const v = revs.filter(r => r.person === id).map(r => r.stars); return { id, n: v.length, m: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }; }).filter(x => x.n);
  if (P.length >= 2) {
    const s = [...P].sort((a, b) => a.m - b.m), lo = s[0], hi = s[s.length - 1];
    if (hi.m > lo.m) {
      A.push({ ico: '🧐', label: 'Harshest critic', who: lo.id, text: `gives ${one(lo.m)}★ on average` });
      A.push({ ico: '🧸', label: 'Soft touch', who: hi.id, text: `gives ${one(hi.m)}★ on average` });
    }
  }
  const D = visibleFilms().map(f => { const v = reviewsOf(f.id).filter(r => PROFILE_IDS.includes(r.person)).sort((a, b) => a.stars - b.stars); return v.length < 2 ? null : { f, lo: v[0], hi: v[v.length - 1], gap: v[v.length - 1].stars - v[0].stars }; })
    .filter(Boolean).sort((a, b) => b.gap - a.gap);
  if (D.length && D[0].gap > 0) A.push({ ico: '⚔️', label: 'Most divisive', film: D[0].f, text: `${D[0].hi.person} ${D[0].hi.stars}★, ${D[0].lo.person} ${D[0].lo.stars}★` });
  const R = rated();
  if (R.length >= 3) { const b = R[R.length - 1]; A.push({ ico: '🪨', label: 'Lump of coal', film: b.f, text: `bottom of the pile on ${one(b.a)}★` }); }
  return A;
}
function awardsBlock() {
  const A = awardList();
  return `<h2 class="row-title" style="margin-top:32px">Awards</h2>
    ${A.length ? `<div class="awards">${A.map(a => `<${a.film ? `button data-act="film" data-id="${a.film.id}"` : 'div'} class="award">
      <span class="award-ico" aria-hidden="true">${a.ico}</span><span class="kicker">${a.label}</span>
      <span class="award-who">${a.who ? `${av(a.who, 'av--xs')} ${a.who}` : esc(a.film.title)}</span>
      <span class="award-text">${esc(a.text)}</span></${a.film ? 'button' : 'div'}>`).join('')}</div>`
    : `<p class="empty">Awards appear once two of you have reviewed a few films: harshest critic, soft touch, most divisive and the lump of coal.</p>`}`;
}

// ───────── Search filters ─────────
const FILTERS = [['unseen', 'Not seen yet'], ['ours', 'On Netflix, Prime or Disney+'], ['quick', 'Under 90 min'], ['kids', 'U & PG only']];
const TYPE_FILTERS = [['A', 'Animated'], ['F', 'Family'], ['C', 'Classic'], ['M', 'Comedy'], ['R', 'Romance'], ['S', 'Shorts']];
function filterChips() {
  return FILTERS.map(([k, l]) => `<button class="fchip" data-f="${k}" aria-pressed="${!!S.f[k]}">${l}</button>`).join('')
    + '<span class="fsep" aria-hidden="true"></span>'
    + TYPE_FILTERS.map(([k, l]) => `<button class="fchip" data-ft="${k}" aria-pressed="${S.f.type === k}">${l}</button>`).join('');
}
function updateSearch() { $('#filters').innerHTML = filterChips(); $('#results').innerHTML = searchResults(); }

// ───────── Who's on the sofa? ─────────
function sofaSheet() {
  const sel = new Set([S.profile]);
  const opt = { quick: false, ours: false };
  let pick = null;
  const s = openSheet('', { label: 'Who’s on the sofa?' });
  const pool = () => {
    const kids = [...sel].some(p => !profileById(p).parent);
    return [...LIBRARY.values()].filter(f => !(kids && isGrownUp(f, S.settings)) && !isMissing(f.id)
      && !watchedBy(f.id).some(v => sel.has(v))
      && (!opt.quick || (runOf(f) && runOf(f) <= 90)) && (!opt.ours || servicesFor(f).length));
  };
  const draw = () => {
    const n = sel.size ? pool().length : 0;
    s.set(`<h2 class="sheet-title">Who’s on the sofa?</h2>
      <p class="label">Who’s watching</p>
      <div class="who-toggles">${PROFILES.map(p => `
        <button class="who-toggle" data-v="${p.id}" aria-pressed="${sel.has(p.id)}" style="--c:${p.color}">
          <span class="av av--sq av--md" style="--c:${p.color}">${p.emoji}</span><span>${p.id}</span><span class="tick">${icon('check')}</span></button>`).join('')}</div>
      <div class="filters filters--sheet">
        <button class="fchip" data-o="quick" aria-pressed="${opt.quick}">Under 90 min</button>
        <button class="fchip" data-o="ours" aria-pressed="${opt.ours}">On Netflix, Prime or Disney+</button>
      </div>
      <p class="muted small">${sel.size ? `${n} film${n === 1 ? '' : 's'} none of you have seen${[...sel].some(p => !profileById(p).parent) ? ', no grown-up films' : ''}` : 'Tick who’s watching'}</p>
      ${pick ? `<div class="sofa-pick" style="--h:${hash(pick.title + pick.year) % 360}">
        ${poster(pick, 'poster--sheet')}
        <div class="fs-info">
          <p class="kicker">Tonight you’re watching</p>
          <h3 class="sheet-title">${esc(pick.title)}</h3>
          <p class="hero-meta"><span>${pick.year}</span>${certBadge(pick)}${runTag(pick)}${serviceChips(pick)}</p>
          <button class="btn btn--white" data-open="${pick.id}">${icon('play')} Open film</button>
        </div></div>` : ''}
      <button class="btn btn--accent btn--block" id="sofaGo" ${n ? '' : 'disabled'}>${icon('shuffle')} ${pick ? 'Pick again' : 'Pick a film'}</button>`);
  };
  s.el.addEventListener('click', e => {
    const v = e.target.closest('[data-v]');
    if (v) { sel.has(v.dataset.v) ? sel.delete(v.dataset.v) : sel.add(v.dataset.v); pick = null; haptic(); draw(); return; }
    const o = e.target.closest('[data-o]');
    if (o) { opt[o.dataset.o] = !opt[o.dataset.o]; pick = null; draw(); return; }
    if (e.target.closest('#sofaGo')) {
      const p = pool().filter(f => f !== pick);
      if (p.length) { pick = p[Math.floor(Math.random() * p.length)]; haptic(); draw(); }
      return;
    }
    const op = e.target.closest('[data-open]');
    if (op) {
      // Remember who's on the sofa so they're already ticked when you log the film (for 12 hours)
      setPref('sofa', { filmId: op.dataset.open, viewers: [...sel], at: Date.now() });
      s.close(); setTimeout(() => filmSheet(op.dataset.open), 250);
    }
  });
  draw();
}

// ───────── Christmas Day reveal ─────────
const seasonYear = () => { const [y, m] = todayStr().split('-').map(Number); return m === 1 ? y - 1 : y; };
function maybeReveal() {
  if (!christmasIsOver() || S.revealShown) return;
  const key = `reveal-${seasonYear()}-${S.profile}`;
  if (pref(key, false)) return;
  const board = scoreboard(S.data, S.settings);
  if (!leaders(board).length) return;
  S.revealShown = true;
  setPref(key, true);
  setTimeout(revealScreen, 600);
}
function revealScreen() {
  const board = scoreboard(S.data, S.settings);
  const first = board.filter(r => placeOf(board, r.total) === 1).map(r => r.id);
  const second = board.filter(r => placeOf(board, r.total) === 2).map(r => r.id);
  const fav = rated()[0];
  const awards = awardList();
  const el = document.createElement('div');
  el.className = 'reveal';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Christmas Day results');
  el.innerHTML = `<div class="reveal-inner">
    <div class="reveal-art">${remoteSVG()}</div>
    <p class="kicker">Merry Christmas!</p>
    <h1 class="reveal-title">And the Golden Remote goes to…</h1>
    <button class="btn btn--accent reveal-go" id="revealGo">🥁 Reveal the winner</button>
    <div class="reveal-results" hidden>
      <div class="reveal-first">${first.map(id => av(id, 'av--sq av--lg')).join('')}<b>${first.join(' & ')}</b>
        <span>🥇 ${board.find(r => r.id === first[0])?.total || 0} points · £20 gift card, the Golden Remote and picks the Boxing Day film</span></div>
      ${second.length ? `<div class="reveal-second">${second.map(id => av(id, 'av--sq av--md')).join('')}<b>${second.join(' & ')}</b><span>🥈 £10 gift card</span></div>` : ''}
      ${fav ? `<p class="reveal-line">🎬 Film of the year: <b>${esc(fav.f.title)}</b> · ${one(fav.a)}★</p>` : ''}
      ${awards.length ? `<ul class="reveal-awards">${awards.map(a => `<li><span>${a.ico}</span><b>${a.label}</b> ${a.who ? a.who : esc(a.film.title)}</li>`).join('')}</ul>` : ''}
      <button class="btn btn--white btn--block" id="revealClose">See the scores</button>
    </div></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); location.hash = '#/scores'; };
  el.addEventListener('click', e => {
    if (e.target.closest('#revealGo')) {
      e.target.closest('#revealGo').disabled = true;
      drumroll(1600);
      setTimeout(() => { $('.reveal-go', el).remove(); $('.reveal-results', el).hidden = false; el.classList.add('done'); fanfare(true); confetti({ count: 220 }); }, 1700);
    }
    if (e.target.closest('#revealClose')) close();
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  $('#revealGo', el).focus();
}

// ───────── Start ─────────
window.addEventListener('hashchange', () => { render(); scrollTo({ top: 0 }); });
window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 20), { passive: true });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

async function start() {
  if (store.mode === 'firebase') {
    const code = pref('family', null);
    if (!code) return familyCodeScreen();
    try { await store.connect(code); } catch { return errorScreen(); }
  }
  store.subscribe(data => {
    S.data = data;
    S.settings = { grownUp: {}, pins: {}, ...data.settings };
    render();
  });
}

function errorScreen() {
  $('#app').innerHTML = `<main class="center-screen"><div class="panel center">
    <h1 class="h1">Can’t connect</h1><p class="muted">Check your internet and try again.</p>
    <button class="btn btn--white btn--block" onclick="location.reload()">Try again</button></div></main>`;
}

function familyCodeScreen() {
  $('#app').innerHTML = `<main class="center-screen"><form class="panel" id="f">
    <div class="logo logo--big">${logo()}</div>
    <h1 class="h1">Family code</h1>
    <p class="muted">Everyone in the family types the same code.</p>
    <input class="input" id="code" required minlength="12" placeholder="e.g. jolly-sprout-4821" autocapitalize="none" spellcheck="false">
    <button class="btn btn--accent btn--block">Continue</button>
    <p class="form-error" id="err"></p></form></main>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const code = $('#code').value.trim().toLowerCase();
    try {
      await store.connect(code);
      if (!(await store.exists())) {
        if (!(await confirmSheet({ title: 'New family?', body: 'Nobody is using this code yet. Start a new scoreboard with it?', confirm: 'Start' }))) return;
        await store.create();
      }
      setPref('family', code);
      start();
    } catch { $('#err').textContent = 'Couldn’t connect. Check your internet.'; }
  };
}

const logo = () => `<span class="logo-mark">${icon('star')}</span><span class="logo-text">Xmas<b>Movies</b></span>`;

// ───────── Who's watching ─────────
function whoScreen() {
  $('#app').innerHTML = `<main class="center-screen who">
    <div class="logo logo--big">${logo()}</div>
    <h1 class="who-title">Who’s watching?</h1>
    <div class="who-grid">${PROFILES.map(p => `
      <button class="who-card" data-pick="${p.id}" style="--c:${p.color}">
        <span class="who-av">${p.emoji}</span>
        <span class="who-name">${p.id}${p.parent ? ` ${icon('lock')}` : ''}</span>
      </button>`).join('')}</div></main>`;
  $$('[data-pick]').forEach(b => b.onclick = async () => {
    const pid = b.dataset.pick;
    if (profileById(pid).parent && !(await pinSheet(pid))) return;
    S.profile = pid;
    setPref('profile', pid);
    location.hash = '#/home';
    render();
  });
}

function pinSheet(pid, change = false) {
  return new Promise(resolve => {
    const saved = S.settings.pins?.[pid];
    let mode = saved && !change ? 'enter' : 'new', first = '', entry = '', ok = false;
    const title = () => mode === 'enter' ? `Enter ${pid}’s PIN` : mode === 'new' ? `Choose a 4-digit PIN for ${pid}` : 'Type it again';
    const s = openSheet(`<div class="pin">
      <h2 class="sheet-title center" id="t">${title()}</h2>
      <div class="pin-dots">${'<span></span>'.repeat(4)}</div>
      <p class="form-error center" id="e"></p>
      <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="pin-key" data-k="${n}">${n}</button>`).join('')}
        <span></span><button class="pin-key" data-k="0">0</button><button class="pin-key pin-key--del" data-k="del" aria-label="Delete">⌫</button></div></div>`,
      { label: 'PIN', onClose: () => resolve(ok) });
    const dots = () => $$('.pin-dots span', s.el).forEach((d, i) => d.classList.toggle('on', i < entry.length));
    const wrong = msg => { $('#e', s.el).textContent = msg; haptic(60); setTimeout(() => { entry = ''; dots(); }, 300); };
    const press = async k => {
      if (k === 'del') entry = entry.slice(0, -1); else if (entry.length < 4) entry += k;
      dots();
      if (entry.length < 4) return;
      const h = await sha256(`xmas:${pid}:${entry}`);
      if (mode === 'enter') { if (h === saved) { ok = true; s.close(); } else wrong('Wrong PIN, try again'); }
      else if (mode === 'new') { first = entry; entry = ''; mode = 'again'; $('#t', s.el).textContent = title(); setTimeout(dots, 100); }
      else if (entry === first) { await store.updateSettings({ pins: { [pid]: h } }); toast('PIN saved'); ok = true; s.close(); }
      else { mode = 'new'; $('#t', s.el).textContent = title(); wrong('They didn’t match, start again'); }
    };
    $$('.pin-key', s.el).forEach(b => b.onclick = () => press(b.dataset.k));
    s.el.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('del'); });
  });
}

// ───────── Layout ─────────
const ROUTES = [['home', 'Home', 'home'], ['search', 'Search', 'search'], ['scores', 'Scores', 'trophy']];
function render() {
  if (!S.data) return;
  if (!me()) return whoScreen();
  maybeReveal();
  if (document.activeElement?.id === 'q') return; // don't interrupt typing
  const route = ROUTES.some(r => `#/${r[0]}` === location.hash) ? location.hash.slice(2) : 'home';
  if (!$('#view')) {
    $('#app').innerHTML = `
      <header class="topbar">
        <a class="logo" href="#/home" aria-label="Home">${logo()}</a>
        <nav class="topnav" aria-label="Main">${ROUTES.map(([id, label]) => `<a href="#/${id}" data-r="${id}">${label}</a>`).join('')}</nav>
        <div class="topbar-right">
          <a class="icon-btn search-btn" href="#/search" aria-label="Search">${icon('search')}</a>
          <button class="me-btn" id="meBtn" aria-label="Change person"></button>
        </div>
      </header>
      <main id="view"></main>
      <nav class="tabbar" aria-label="Main">${ROUTES.map(([id, label, ic]) => `<a href="#/${id}" class="tab" data-r="${id}">${icon(ic)}<span>${label}</span></a>`).join('')}</nav>`;
    $('#meBtn').onclick = menu;
  }
  $('#meBtn').innerHTML = av(S.profile, 'av--sq');
  $$('[data-r]').forEach(t => t.setAttribute('aria-current', t.dataset.r === route ? 'page' : 'false'));
  const view = $('#view');
  view.className = `view view--${route}`;
  view.innerHTML = route === 'search' ? searchPage() : route === 'scores' ? scoresPage() : homePage();
  if (route === 'search') $('#q').focus({ preventScroll: true });
}

// ───────── Home ─────────
function homePage() {
  const films = visibleFilms();
  const unwatched = films.filter(f => !isWatched(f.id) && !f.short);
  const picks = seededShuffle(unwatched, todayStr() + S.profile + S.shuffle);
  const hero = picks[0] || films[0];
  const board = scoreboard(S.data, S.settings);
  const top = leaders(board);
  const recent = [...new Map(sortedWatches(S.data).reverse().map(w => [w.filmId, LIBRARY.get(w.filmId)])).values()].filter(vis);
  const by = (fn) => seededShuffle(films.filter(fn), todayStr()).sort((a, b) => isWatched(a.id) - isWatched(b.id));
  const days = daysUntilChristmas();
  const { pts } = pointsFor(hero, PROFILE_IDS, S.settings);

  return `
  <section class="hero hero--rules" style="--h:${hash(hero.title + hero.year) % 360}">
    <div class="hero-bg" aria-hidden="true"></div>
    ${rulesPanel()}
    <div class="hero-inner">
      <div class="hero-copy">
        <p class="hero-kicker"><span class="pill">Tonight’s pick</span> ${days > 0 ? `${days} ${days === 1 ? 'sleep' : 'sleeps'} till Christmas` : 'Merry Christmas! 🎄'}</p>
        <h1 class="hero-title">${esc(hero.title)}</h1>
        <p class="hero-meta"><span class="match">${isGrownUp(hero, S.settings) ? '' : `Up to ${pts} pts each`}</span><span>${hero.year}</span>${certBadge(hero)}${runTag(hero)}<span class="hd">${hero.short ? 'SHORT' : typeNames(hero)}</span>${serviceChips(hero)}</p>
        <div class="hero-actions">
          <button class="btn btn--white" data-act="where" data-id="${hero.id}">${icon('play')} Where to watch</button>
          <button class="btn btn--glass" data-act="watched" data-id="${hero.id}">${icon('check')} We watched it</button>
          <button class="btn btn--glass btn--icon" data-act="shuffle" aria-label="Pick another film">${icon('shuffle')}</button>
          <button class="btn btn--glass" data-act="sofa">${icon('users')} Who’s on the sofa?</button>
        </div>
      </div>
      <div class="hero-poster">${poster(hero, 'poster--hero')}</div>
    </div>
  </section>

  ${row('⚑ Can’t find these', missingFilms(), { sub: 'Flagged by the family. Open one and untick when it’s sorted.' })}

  <section class="row row--scores">
    <div class="row-head"><h2 class="row-title">The race for £20 & the Golden Remote</h2><a class="row-link" href="#/scores">See all ${icon('chevron')}</a></div>
    <div class="row-track">
      ${board.map((r, i) => `<a class="score-tile ${top.includes(r.id) ? 'is-top' : ''}" href="#/scores" style="--c:${profileById(r.id).color}">
        <span class="st-rank">${i + 1}</span>${av(r.id, 'av--sq av--lg')}
        <span class="st-name">${r.id}${top.includes(r.id) ? ' 👑' : ''}</span>${prizeBadge(placeOf(board, r.total))}
        <span class="st-pts"><b>${r.total}</b> pts</span></a>`).join('')}
    </div>
  </section>

  ${marquee()}

  ${row('Watched by the family', recent, { sub: `${recent.length}` })}
  ${row('Family’s top rated', films.filter(f => reviewsOf(f.id).length).sort((a, b) => avgStars(b.id) - avgStars(a.id)), { sub: '★ from your reviews' })}
  ${row('Top picks for tonight', picks.slice(1, 16))}
  ${row('On Netflix', by(f => servicesFor(f).includes('netflix')), { sub: 'Included with your subscription' })}
  ${row('On Prime Video', by(f => servicesFor(f).includes('prime')), { sub: 'Included with your subscription' })}
  ${row('On Disney+', by(f => servicesFor(f).includes('disney')), { sub: 'Included with your subscription' })}
  ${row('Old-time classics', by(f => f.year < POINTS.classicBefore && !f.short), { sub: `+${POINTS.classic} bonus points each` })}
  ${row('Family favourites', by(f => f.types.includes('F') && !f.short && f.year >= 1970))}
  ${row('Animated', by(f => f.types.includes('A')))}
  ${row('Make us laugh', by(f => f.types.includes('M') && f.year >= 1970))}
  ${row('Cosy romance', by(f => f.types.includes('R')))}
  ${row('Something different', by(f => f.types.includes('X') && !isGrownUp(f, S.settings)))}
  ${isParent() ? row('Grown-ups only', by(f => isGrownUp(f, S.settings)), { sub: 'Only Mum and Dad can see these' }) : ''}
  ${row('Quick watch: shorts', by(f => f.short), { sub: `${POINTS.short} pts each` })}
  <p class="credit">Film posters from <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>. This app uses the TMDB API but is not endorsed or certified by TMDB.</p>`;
}

// ───────── Search ─────────
function searchPage() {
  return `<div class="page">
    <label class="search">${icon('search')}<span class="sr-only">Search</span>
      <input type="search" id="q" class="input" placeholder="Search Christmas films" value="${esc(S.q)}" autocomplete="off"></label>
    <div class="filters" id="filters">${filterChips()}</div>
    <p class="muted small" id="count"></p>
    <div class="grid" id="results">${searchResults()}</div></div>`;
}
function searchResults() {
  const q = S.q.trim().toLowerCase();
  const F = S.f;
  const list = visibleFilms().filter(f => !q || `${f.title} ${f.year}`.toLowerCase().includes(q))
    .filter(f => (!F.unseen || !watchedBy(f.id).includes(S.profile))
      && (!F.ours || servicesFor(f).length)
      && (!F.quick || (runOf(f) && runOf(f) <= 90))
      && (!F.kids || ['U', 'PG'].includes(certOf(f)))
      && (!F.type || (F.type === 'S' ? f.short : f.types.includes(F.type))))
    .sort((a, b) => a.title.replace(/^(the|a) /i, '').localeCompare(b.title.replace(/^(the|a) /i, '')));
  queueMicrotask(() => { const c = $('#count'); if (c) c.textContent = `${list.length} film${list.length === 1 ? '' : 's'}`; });
  return list.length ? list.map(tile).join('') : `<p class="empty">No films match${S.q ? ` “${esc(S.q)}”` : ''}. Try turning off a filter.</p>`;
}

// ───────── Scores ─────────
function scoresPage() {
  const board = scoreboard(S.data, S.settings);
  const top = leaders(board);
  const over = christmasIsOver();
  const max = Math.max(1, board[0]?.total || 0);
  const history = sortedWatches(S.data).reverse().filter(w => vis(LIBRARY.get(w.filmId)));
  return `<div class="page page--rules">
    ${rulesPanel()}
    <section class="remote">
      <div class="remote-art">${remoteSVG()}</div>
      <div>
        <p class="kicker">The Golden Remote</p>
        <h1 class="h1">${top.length ? `${over ? 'Winner' : 'Winning'}: ${top.join(' & ')}` : 'Nobody yet!'}</h1>
        <p class="muted"><b>1st</b> wins a £20 gift card 🎁, the Golden Remote 🏆 and picks the Boxing Day film. <b>2nd</b> wins a £10 gift card 🎁.</p>
      </div>
    </section>

    <ol class="board">${board.map((r, i) => `
      <li class="board-row ${top.includes(r.id) ? 'is-top' : ''}" style="--c:${profileById(r.id).color}">
        <span class="br-rank">${i + 1}</span>${av(r.id, 'av--sq av--lg')}
        <span class="br-main"><span class="br-name">${r.id} ${prizeBadge(placeOf(board, r.total))}</span>
          <span class="bar"><span style="width:${r.total / max * 100}%"></span></span>
          <span class="muted small">${r.films} ${r.films === 1 ? 'film' : 'films'}</span></span>
        <span class="br-pts">${r.total}<small>pts</small></span>
      </li>`).join('')}</ol>

    ${christmasIsOver() && top.length ? `<button class="btn btn--ghost btn--block" data-act="reveal">🎉 Replay the Christmas reveal</button>` : ''}

    ${awardsBlock()}

    <h2 class="row-title" style="margin-top:32px">Watch history</h2>
    ${history.length ? `<ul class="history">${history.map(w => {
      const f = LIBRARY.get(w.filmId);
      const { together, pair } = pointsFor(f, w.viewers, S.settings);
      return `<li>${poster(f, 'poster--mini')}
        <span class="h-main"><strong>${esc(f.title)}</strong><span class="muted small">${prettyDate(w.date)}${together ? ' · 👪 double points' : pair ? ' · 👫 1½ × points' : ''}</span></span>
        <span class="av-row">${w.viewers.map(v => av(v, 'av--xs')).join('')}</span>
        ${canDelete(w) ? `<button class="icon-btn" data-act="del" data-id="${w.id}" aria-label="Delete">${icon(isParent() ? 'trash' : 'undo')}</button>` : ''}</li>`;
    }).join('')}</ul>` : `<p class="empty">Nothing watched yet. Pick a film from Home!</p>`}
  </div>`;
}

// ───────── Film sheet: reviews + who watched it ─────────
function filmSheet(filmId) {
  const f = LIBRARY.get(filmId);
  if (!vis(f)) return;
  const grown = isGrownUp(f, S.settings);
  const allowed = grown ? ['Dad', 'Mum'] : PROFILE_IDS;
  const sofa = pref('sofa', null);
  const fromSofa = sofa?.filmId === filmId && Date.now() - (sofa.at || 0) < 12 * 3600 * 1000 ? sofa.viewers.filter(p => allowed.includes(p)) : null;
  const sel = new Set(fromSofa?.length ? fromSofa : allowed.includes(S.profile) ? [S.profile] : []); // the sofa crowd, or just you
  const key = `${filmId}__${S.profile}`;
  let myStars = S.data.reviews?.[key]?.stars || 0;
  let myText = S.data.reviews?.[key]?.text || '';
  const s = openSheet('', { label: f.title, wide: true });
  const draw = () => {
    const { pts, base, classic, together, pair } = pointsFor(f, [...sel], S.settings);
    const who = watchedBy(filmId);
    const iWatched = who.includes(S.profile);
    const reviews = reviewsOf(filmId);
    const others = reviews.filter(r => r.person !== S.profile);
    const sum = `${base}${classic ? ` + ${classic} classic bonus` : ''}${together ? ' × 2 all four together' : pair ? ' × 1½ watching together' : ''}`;

    const logBlock = `
      <p class="label">${iWatched ? 'Watched it again?' : 'Who watched it?'}</p>
      ${fromSofa?.length && !iWatched ? `<p class="muted small sofa-note">${icon('users')} Ticked from Who’s on the sofa. Change it if someone wandered off.</p>` : ''}
      <div class="who-toggles">${PROFILES.map(p => `
        <button class="who-toggle" data-v="${p.id}" aria-pressed="${sel.has(p.id)}" ${allowed.includes(p.id) ? '' : 'disabled'} style="--c:${p.color}">
          <span class="av av--sq av--md" style="--c:${p.color}">${p.emoji}</span><span>${p.id}</span><span class="tick">${icon('check')}</span></button>`).join('')}</div>
      <div class="bonus ${together ? 'is-family' : ''}">${sel.size ? `${together ? '👪 ' : pair ? '👫 ' : ''}<b>${pts} points each</b><span class="bonus-sum">${sum !== String(pts) ? sum : ''}</span>` : 'Tick who watched it'}</div>
      ${!together && !grown && sel.size ? `<p class="hint-line">${pair ? 'Tick all four for double points!' : 'Watch with someone for 1½ × points, or all four for double!'}</p>` : ''}
      <button class="btn ${iWatched ? 'btn--ghost' : 'btn--accent'} btn--block" id="save" ${sel.size ? '' : 'disabled'}>${iWatched ? 'Log another watch' : 'Save'}</button>`;

    const reviewBlock = iWatched ? `
      <div class="review-box">
        <p class="label">${S.data.reviews?.[key] ? 'Your review' : 'How was it? Leave a review'}</p>
        <div class="star-pick" role="radiogroup" aria-label="Your rating">${[1, 2, 3, 4, 5].map(i => `<button class="star ${i <= myStars ? 'on' : ''}" data-star="${i}" role="radio" aria-checked="${i === myStars}" aria-label="${i} star${i > 1 ? 's' : ''}">★</button>`).join('')}</div>
        <textarea class="input textarea" id="rtext" maxlength="200" rows="2" placeholder="Say something about it (optional)">${esc(myText)}</textarea>
        <button class="btn btn--accent btn--block" id="postReview" ${myStars ? '' : 'disabled'}>${S.data.reviews?.[key] ? 'Update review' : 'Post review'}</button>
      </div>` : '';

    s.set(`
      <div class="fs-top" style="--h:${hash(f.title + f.year) % 360}">
        ${poster(f, 'poster--sheet')}
        <div class="fs-info">
          <h2 class="sheet-title">${esc(f.title)}</h2>
          <p class="hero-meta"><span>${f.year}</span>${certBadge(f)}${runTag(f)}<span class="hd">${f.short ? 'SHORT' : typeNames(f)}</span>${classic ? `<span class="hd hd--gold">Classic +${classic}</span>` : ''}</p>
          ${reviews.length ? `<p class="avg">${stars(avgStars(filmId))} <span>${(Math.round(avgStars(filmId) * 10) / 10).toFixed(1)} · ${reviews.length} review${reviews.length > 1 ? 's' : ''}</span></p>` : ''}
          ${who.length ? `<p class="seen-by">${icon('check')} Watched by ${who.join(', ')}</p>` : ''}
        </div>
      </div>
      ${whereToWatch(f)}
      ${iWatched ? reviewBlock : logBlock}
      ${(iWatched ? reviews.filter(r => r.person !== S.profile) : reviews).length ? `
        <p class="label">Family reviews</p>
        <ul class="reviews">${(iWatched ? others : reviews).map(r => `<li>${av(r.person, 'av--sq av--md')}
          <div><p class="rv-head"><b>${r.person}</b> ${stars(r.stars, 'stars--sm')}</p>${r.text ? `<p class="rv-text">${esc(r.text)}</p>` : ''}</div></li>`).join('')}</ul>` : ''}
      ${iWatched ? logBlock : ''}
      <label class="switch-row"><span><strong>Can’t find this film</strong><span class="muted small">${isMissing(filmId) ? `Flagged by ${esc(S.settings.missing[filmId].by || 'someone')}. Untick when it’s sorted.` : 'Flags it at the top of Home'}</span></span><input type="checkbox" class="switch" id="missing" ${isMissing(filmId) ? 'checked' : ''}></label>
      ${isParent() ? `<label class="switch-row"><span><strong>Grown-up film</strong><span class="muted small">Hidden from Rosie and Meredith</span></span><input type="checkbox" class="switch" id="grown" ${grown ? 'checked' : ''}></label>` : ''}
    `);
    const ta = $('#rtext', s.el);
    if (ta) ta.addEventListener('input', () => { myText = ta.value; });
  };
  s.el.addEventListener('click', async e => {
    const st = e.target.closest('[data-star]');
    if (st) { myStars = Number(st.dataset.star); haptic(); draw(); return; }
    if (e.target.closest('#postReview')) {
      await store.put('reviews', key, { filmId, person: S.profile, stars: myStars, text: myText.trim().slice(0, 200), at: Date.now() });
      toast(`⭐ Review posted – ${myStars} star${myStars > 1 ? 's' : ''}`);
      s.close();
      return;
    }
    const t = e.target.closest('[data-v]');
    if (t && !t.disabled) { sel.has(t.dataset.v) ? sel.delete(t.dataset.v) : sel.add(t.dataset.v); haptic(); draw(); return; }
    if (e.target.closest('#save')) {
      const viewers = PROFILE_IDS.filter(p => sel.has(p));
      const firstTime = !watchedBy(filmId).includes(S.profile);
      const { pts, together, pair } = pointsFor(f, viewers, S.settings);
      if (pref('sofa', null)?.filmId === filmId) setPref('sofa', null);
      const wid = `w${Date.now().toString(36)}`;
      await store.put('watches', wid, { filmId, viewers, date: todayStr(), createdBy: S.profile, createdAt: Date.now() });
      s.close();
      if (together) confetti();
      toast(together ? `👪 Watched together! +${pts} points each` : pair ? `👫 Watched together! +${pts} points each` : `+${pts} points 🎉`,
        { action: 'Undo', ms: 8000, onAction: async () => { await store.del('watches', wid); closeAllSheets(); toast('Undone – points taken off'); } });
      // Straight on to the review
      if (firstTime && viewers.includes(S.profile)) setTimeout(() => filmSheet(filmId), 450);
    }
  });
  s.el.addEventListener('change', async e => {
    if (e.target.id === 'missing') {
      const on = e.target.checked;
      await store.updateSettings({ missing: { [filmId]: on ? { by: S.profile, at: Date.now() } : null } });
      toast(on ? '⚑ Flagged as can’t find' : 'Unflagged');
      return;
    }
    if (e.target.id === 'grown') {
      await store.updateSettings({ grownUp: { [filmId]: e.target.checked } });
      s.close();
      toast(e.target.checked ? 'Hidden from the girls' : 'Everyone can see it now');
    }
  });
  draw();
}

// ───────── Menu ─────────
function menu() {
  const s = openSheet(`
    <div class="menu-head">${av(S.profile, 'av--sq av--lg')}<h2 class="sheet-title">${me().id}</h2></div>
    <div class="menu-list">
      <button class="menu-item" data-m="switch">${icon('users')} Switch profile</button>
      ${isParent() ? `<button class="menu-item" data-m="pin">${icon('lock')} Change my PIN</button>
      <button class="menu-item" data-m="reset">${icon('undo')} Start again for next Christmas</button>` : ''}
    </div>`, { label: 'Menu' });
  s.el.addEventListener('click', async e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'switch') { s.close(); S.profile = null; setPref('profile', null); $('#app').innerHTML = ''; render(); }
    if (m === 'pin') { s.close(); pinSheet(S.profile, true); }
    if (m === 'reset' && await confirmSheet({ title: 'Start again?', body: 'This clears all the watched films and points for everyone.', confirm: 'Clear everything', danger: true })) {
      await store.clear(['watches']);
      closeAllSheets();
      toast('All cleared – ready for next Christmas 🎄');
    }
  });
}

// ───────── Events ─────────
document.addEventListener('click', async e => {
  const arrow = e.target.closest('[data-scroll]');
  if (arrow) {
    const track = arrow.closest('.row').querySelector('.row-track');
    track.scrollBy({ left: Number(arrow.dataset.scroll) * track.clientWidth * 0.85, behavior: 'smooth' });
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { act, id } = el.dataset;
  if (act === 'film' || act === 'watched') filmSheet(id);
  if (act === 'where') { filmSheet(id); setTimeout(() => document.querySelector('.sheet #where')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 350); }
  if (act === 'shuffle') { S.shuffle++; render(); }
  if (act === 'sofa') sofaSheet();
  if (act === 'reveal') revealScreen();
  if (act === 'del' && await confirmSheet({ title: isParent() ? 'Delete this?' : 'Undo this?', body: 'The points for it will be taken away.', confirm: isParent() ? 'Delete' : 'Undo', danger: true })) {
    await store.del('watches', id);
  }
});
document.addEventListener('toggle', e => { if (e.target.classList?.contains('rules')) S.rulesOpen = e.target.open; }, true);
document.addEventListener('click', e => {
  const f = e.target.closest('#filters [data-f]');
  if (f) { S.f[f.dataset.f] = !S.f[f.dataset.f]; updateSearch(); return; }
  const t = e.target.closest('#filters [data-ft]');
  if (t) { S.f.type = S.f.type === t.dataset.ft ? '' : t.dataset.ft; updateSearch(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.q = e.target.value; $('#results').innerHTML = searchResults(); }
});

function remoteSVG() {
  return `<svg class="golden-remote" viewBox="0 0 140 220" role="img" aria-label="Golden Remote">
    <defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".4" stop-color="#F5C451"/><stop offset="1" stop-color="#9A6A12"/></linearGradient></defs>
    <path d="M70 2l4.4 9 9.9 1.4-7.2 7 1.7 9.8L70 24.6l-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z" fill="url(#gold)"/>
    <rect x="38" y="22" width="64" height="150" rx="20" fill="url(#gold)"/>
    <rect x="48" y="34" width="44" height="22" rx="6" fill="#2A1C05" opacity=".85"/><circle cx="82" cy="45" r="5" fill="#FF4D5E"/>
    <circle cx="70" cy="82" r="13" fill="none" stroke="#7A5210" stroke-width="3" opacity=".7"/>
    ${[0, 1, 2].map(r => [0, 1, 2].map(c => `<rect x="${51 + c * 14}" y="${106 + r * 16}" width="10" height="9" rx="3" fill="#7A5210" opacity=".55"/>`).join('')).join('')}
    <path d="M30 178h80l8 22H22z" fill="#3A2506"/><rect x="16" y="198" width="108" height="16" rx="4" fill="#2A1A04"/></svg>`;
}

start();
