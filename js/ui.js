// Small UI helpers: escaping, sheets, toasts, confetti, snow, sound.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function pref(key, fallback) {
  try { const v = localStorage.getItem('xmas-pref-' + key); return v === null ? fallback : JSON.parse(v); }
  catch { return fallback; }
}
export function setPref(key, val) {
  try { localStorage.setItem('xmas-pref-' + key, JSON.stringify(val)); } catch { /* ignore */ }
}

export function haptic(ms = 8) {
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

// ───────── Sheets (bottom sheet on phones, dialog on larger screens) ─────────
let sheetStack = [];
export function openSheet(html, { onClose, wide = false, label = 'Dialog' } = {}) {
  const root = $('#sheets');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-close></div>
    <section class="sheet ${wide ? 'sheet--wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">
      <div class="sheet-grip" aria-hidden="true"></div>
      <button class="icon-btn sheet-close" data-close aria-label="Close">${icon('x')}</button>
      <div class="sheet-body">${html}</div>
    </section>`;
  root.appendChild(wrap);
  const prevFocus = document.activeElement;
  const sheet = $('.sheet', wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => {
    if (!wrap.isConnected) return;
    wrap.classList.remove('open');
    sheetStack = sheetStack.filter(s => s !== api);
    setTimeout(() => wrap.remove(), reduceMotion() ? 0 : 260);
    document.body.classList.toggle('has-sheet', sheetStack.length > 0);
    onClose?.();
    prevFocus?.focus?.({ preventScroll: true });
  };
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  // swipe down to close on touch
  let startY = null;
  $('.sheet-grip', wrap).addEventListener('touchstart', e => { startY = e.touches[0].clientY; }, { passive: true });
  $('.sheet-grip', wrap).addEventListener('touchend', e => { if (startY !== null && e.changedTouches[0].clientY - startY > 60) close(); startY = null; });
  const api = { el: sheet, body: $('.sheet-body', wrap), close, set: h => { $('.sheet-body', wrap).innerHTML = h; } };
  sheetStack.push(api);
  document.body.classList.add('has-sheet');
  setTimeout(() => (sheet.querySelector('[autofocus]') || sheet).focus({ preventScroll: true }), 50);
  return api;
}
export const topSheet = () => sheetStack[sheetStack.length - 1];
export const closeAllSheets = () => [...sheetStack].reverse().forEach(s => s.close());

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheetStack.length) { e.preventDefault(); topSheet().close(); }
  if (e.key === 'Tab' && sheetStack.length) {
    const s = topSheet().el;
    const f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', s).filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

// ───────── Toasts ─────────
export function toast(msg, { action, onAction, tone = '', ms = 3200 } = {}) {
  const root = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast ${tone}`;
  t.setAttribute('role', 'status');
  t.innerHTML = `<span>${msg}</span>${action ? `<button class="toast-action">${esc(action)}</button>` : ''}`;
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  const done = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); };
  const timer = setTimeout(done, action ? Math.max(ms, 5000) : ms);
  if (action) $('.toast-action', t).addEventListener('click', () => { clearTimeout(timer); done(); onAction?.(); });
}

// ───────── Confirm ─────────
export function confirmSheet({ title, body = '', confirm = 'Yes', danger = false, typed = null }) {
  return new Promise(resolve => {
    let ok = false;
    const s = openSheet(`
      <h2 class="sheet-title">${esc(title)}</h2>
      ${body ? `<p class="muted">${body}</p>` : ''}
      ${typed ? `<label class="field"><span>Type <strong>${esc(typed)}</strong> to confirm</span><input class="input" id="typed" autocomplete="off" autocapitalize="characters"></label>` : ''}
      <div class="btn-row">
        <button class="btn btn--ghost" data-close>Cancel</button>
        <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" id="ok" ${typed ? 'disabled' : ''}>${esc(confirm)}</button>
      </div>`, { label: title, onClose: () => resolve(ok) });
    if (typed) $('#typed', s.el).addEventListener('input', e => { $('#ok', s.el).disabled = e.target.value.trim().toUpperCase() !== typed; });
    $('#ok', s.el).addEventListener('click', () => { ok = true; s.close(); });
  });
}

// ───────── Confetti ─────────
export function confetti({ count = 120, colors = ['#C0304A', '#2F7A55', '#E2B04A', '#F5EBDD', '#4A78C2'] } = {}) {
  if (reduceMotion()) return;
  const c = document.createElement('canvas');
  c.className = 'fx-canvas';
  document.body.appendChild(c);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
  const ctx = c.getContext('2d');
  const parts = Array.from({ length: count }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35,
    vx: (Math.random() - 0.5) * 16 * dpr, vy: (-Math.random() * 14 - 6) * dpr,
    r: (4 + Math.random() * 5) * dpr, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
    col: colors[Math.floor(Math.random() * colors.length)], shape: Math.random() > 0.5,
  }));
  let frame = 0;
  const tick = () => {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.45 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col;
      if (p.shape) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.4, 0, 6.3); ctx.fill(); }
      ctx.restore();
    }
    if (++frame < 160) requestAnimationFrame(tick); else c.remove();
  };
  tick();
}

// ───────── Snow ─────────
let snowRaf = null;
export function setSnow(on) {
  let c = $('#snow');
  if (!on || reduceMotion()) { if (c) c.remove(); cancelAnimationFrame(snowRaf); return; }
  if (c) return;
  c = document.createElement('canvas');
  c.id = 'snow';
  c.setAttribute('aria-hidden', 'true');
  document.body.prepend(c);
  const ctx = c.getContext('2d');
  let W, H, dpr;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = c.width = innerWidth * dpr; H = c.height = innerHeight * dpr; };
  size();
  addEventListener('resize', size);
  const flakes = Array.from({ length: innerWidth < 600 ? 28 : 55 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.6, s: Math.random() * 0.25 + 0.12, d: Math.random() * 6.28 }));
  const tick = () => {
    if (!c.isConnected) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || 'rgba(255,255,255,.7)';
    for (const f of flakes) {
      f.y += f.s / 1000 * 1.6; f.d += 0.01;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.beginPath();
      ctx.arc((f.x + Math.sin(f.d) * 0.008) * W, f.y * H, f.r * dpr, 0, 6.3);
      ctx.fill();
    }
    snowRaf = requestAnimationFrame(tick);
  };
  tick();
}

// ───────── Sound (tiny synth fanfare, no files) ─────────
let actx;
export function fanfare(big = false) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = big ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5] : [659.25, 783.99, 1046.5];
    const durs = big ? [0.14, 0.14, 0.14, 0.32, 0.12, 0.6] : [0.1, 0.1, 0.3];
    let t = actx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + durs[i] + 0.15);
      o.connect(g).connect(actx.destination);
      o.start(t); o.stop(t + durs[i] + 0.2);
      t += durs[i];
    });
  } catch { /* audio not available */ }
}
export function drumroll(ms = 1200) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const len = ms / 1000;
    const buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / actx.sampleRate;
      d[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 22)) * Math.min(1, t * 2) * 0.25;
    }
    const src = actx.createBufferSource();
    const f = actx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900;
    src.buffer = buf; src.connect(f).connect(actx.destination); src.start();
  } catch { /* audio not available */ }
}

// ───────── Counter tick-up ─────────
export function animateCounters(root = document) {
  for (const el of $$('[data-count]', root)) {
    const to = Number(el.dataset.count);
    const from = Number(el.dataset.from ?? 0);
    if (reduceMotion() || from === to) { el.textContent = to; continue; }
    const start = performance.now(), dur = 700;
    const step = now => {
      const k = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// ───────── Icons (inline, stroke-based) ─────────
const ICONS = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 5.5 5.8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-7 0-4.5-4-7-4-11-2.5 1.5-4 4-4 6-1-1-1.5-2-1.5-3C7 9 5 11.5 5 15c0 4.3 3 7 7 7Z"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  play: '<path d="M7 4v16l13-8L7 4Z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  download: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18H7Z"/>',
  wifiOff: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.3-1.7M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5"/><circle cx="12" cy="20" r="1"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export async function sha256(text) {
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
  return 'x' + (h >>> 0).toString(16);
}
