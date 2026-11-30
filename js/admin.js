/* Masjid OS — phone control panel. Talks to server.py; every change reaches the TV instantly.
   The first page is a compact remote that fits on one screen without scrolling. Everything else
   (Quran search and controls, messages, iqamah, location, sounds, display…) opens from it. */
'use strict';
(() => {
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
const pad = n => String(n).padStart(2, '0');
const PRAYERS5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const CLIENT = 'ph-' + Math.random().toString(36).slice(2, 8);
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { return null; } };
const buzz = () => { try { navigator.vibrate?.(8); } catch {} };
const typingNow = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

let S = null, PIN = store('mos.pin') || '', KEY = store('mos.key') || '', page = 'remote', saveT = null, pending = false;
let TV = {}, live = false;

/* ───────────── icons ───────────── */
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  chevL: '<path d="M15 6l-6 6 6 6"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  display: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  quran: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  playpause: '<path class="fill" d="M3.5 6.5v11l8-5.5z"/><path d="M15.5 6.5v11M20 6.5v11"/>',
  play: '<path class="fill" d="M8 5.5v13l11-6.5z"/>',
  pause: '<rect class="fill" x="6.5" y="5" width="4" height="14" rx="1"/><rect class="fill" x="13.5" y="5" width="4" height="14" rx="1"/>',
  prev: '<path class="fill" d="M17 6v12l-8.5-6z"/><path d="M6.5 6v12"/>',
  next: '<path class="fill" d="M7 6v12l8.5-6z"/><path d="M17.5 6v12"/>',
  skipPrev: '<path class="fill" d="M12 6v12L4 12zM20 6v12l-8-6z"/>',
  skipNext: '<path class="fill" d="M12 6v12l8-6zM4 6v12l8-6z"/>',
  stop: '<rect class="fill" x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>',
  pin: '<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  target: '<circle cx="12" cy="12" r="6.5"/><circle class="fill" cx="12" cy="12" r="2.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  megaphone: '<path d="M4 10v4h3l7 4V6L7 10z"/><path d="M17 9.5a3.5 3.5 0 0 1 0 5"/>',
  qr: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5s1.1-5.9 3.5-8.5z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
};
const ic = (n, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
/* button with an icon and a visible label / icon-only button with an accessible label */
const ibtn = (cls, icon, label, onclick, attrs = {}) => h('button', { class: cls, onclick, type: 'button', html: ic(icon) + `<span>${esc(label)}</span>`, ...attrs });
const icBtn = (cls, icon, label, onclick, attrs = {}) => h('button', { class: cls, onclick, type: 'button', 'aria-label': label, title: label, html: ic(icon), ...attrs });

/* ───────────── language ───────────── */
function applyLang() {
  const lang = store('mos.lang') || S?.language?.ui || 'en';
  setLang(lang, S?.language?.digits || 'auto');
  document.documentElement.lang = I18N.lang;
  document.documentElement.dir = LANGS[I18N.lang].dir;
}
/* text in the TV's own language (for messages shown on the screen) */
const tvT = k => { const r = STR[k]; return r ? (r[LANG_IDX[S?.language?.ui] ?? 0] || r[0]) : k; };

/* ───────────── server API ───────────── */
async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = { 'X-PIN': PIN, 'X-Key': KEY, 'X-Client': CLIENT };
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  const r = await fetch(path, { method, headers, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store' });
  if (r.status === 401) { showLogin(); throw new Error('auth'); }
  return r.json();
}
const command = body => api('/api/command', { method: 'POST', body });
const key = k => { buzz(); return command({ type: 'key', key: k }).catch(() => toast(t('aOffline'))); };
const action = (name, extra = {}, note) => command({ type: 'action', name, ...extra }).then(() => { if (note) toast(note); }).catch(() => toast(t('aOffline')));
const quran = (op, extra = {}) => { buzz(); return action('quran', { op, ...extra }); };

function save() {
  clearTimeout(saveT);
  pending = true;
  saveT = setTimeout(async () => {
    // the reader's own state (last position, options) belongs to the TV and changes there; never overwrite it with an old copy
    const { quran: _own, ...rest } = S;
    try { await api('/api/settings', { method: 'PUT', body: { settings: rest } }); toast(t('aSaved')); } catch { toast(t('aOffline')); }
    pending = false;
  }, 450);
}

/* ───────────── settings helpers ───────────── */
const getPath = p => p.split('.').reduce((o, k) => o?.[k], S);
const setPath = (p, v) => { const ks = p.split('.'); let o = S; ks.slice(0, -1).forEach(k => { o[k] ??= {}; o = o[k]; }); o[ks.at(-1)] = v; };
const row = (label, control, hint, col) => h('div', { class: 'row' + (col ? ' col' : '') }, h('div', { class: 'lbl' }, h('b', {}, label), hint ? h('small', {}, hint) : null), control);
function inp(path, type = 'text', attrs = {}, after) {
  const el = h('input', { class: 'input', type, ...attrs });
  el.value = getPath(path) ?? '';
  el.addEventListener('change', () => { setPath(path, type === 'number' ? (el.value === '' ? 0 : +el.value) : el.value); save(); after?.(); });
  return el;
}
function sel(path, options, after) {
  const el = h('select', { class: 'input' }, options.map(([v, l]) => h('option', { value: v }, l)));
  el.value = String(getPath(path));
  el.addEventListener('change', () => { setPath(path, typeof getPath(path) === 'number' ? +el.value : el.value); save(); after?.(el.value); });
  return el;
}
function tog(path, after) {
  const el = h('button', { class: 'switch', type: 'button', 'aria-pressed': String(!!getPath(path)) });
  el.onclick = () => { const v = !getPath(path); setPath(path, v); el.setAttribute('aria-pressed', String(v)); save(); after?.(v); };
  return el;
}
function chip(path, label) {
  const el = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(getPath(path) !== false) }, label);
  el.onclick = () => { const v = getPath(path) === false; setPath(path, v); el.setAttribute('aria-pressed', String(v)); save(); };
  return el;
}
const card = (...kids) => h('div', { class: 'card' }, ...kids);
const rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };

/* ───────────── prayer times (same maths as the TV) ───────────── */
function zonedNow(tz) {
  let p;
  try { p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date()); }
  catch { return zonedNow('UTC'); }
  const g = x => +p.find(q => q.type === x)?.value;
  return { y: g('year'), m: g('month'), d: g('day'), h: g('hour') % 24, mi: g('minute'), s: g('second') };
}
function tzOff(tz, y, m, d) {
  const utc = Date.UTC(y, m - 1, d, 12);
  let p;
  try { p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(utc)); }
  catch { return 0; }
  const g = x => +p.find(q => q.type === x)?.value;
  return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')) - utc) / 3600000;
}
const parseHM = s => { const r = /^(\d{1,2}):(\d{2})/.exec(s || ''); return r ? +r[1] + +r[2] / 60 : null; };
function iq(k, begin) {
  const c = S.iqamah[k] || {};
  let v = begin + (+c.offset || 0) / 60;
  if (c.mode === 'fixed') { const f = parseHM(c.time); if (f != null && f >= begin) v = f; }
  const r = +S.iqamah.round;
  if (r > 0 && c.mode !== 'fixed') v = Math.ceil(Math.round(v * 60) / r) * r / 60;
  return v;
}
function timesFor(y, m, d) {
  const L = S.location, C = S.calc;
  const tt = PrayTimes.compute(y, m, d, +L.lat, +L.lng, tzOff(L.tz, y, m, d), { method: C.method, asr: C.asr, highLat: C.highLat, elevation: L.elevation,
    customFajr: C.customFajr, customIsha: C.customIsha, adjust: C.adjust });
  const fri = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 5 && S.jumuah.enabled;
  const list = [
    { key: 'fajr', begin: tt.fajr, iqamah: iq('fajr', tt.fajr) },
    { key: 'sunrise', begin: tt.sunrise },
    fri ? { key: 'jumuah', begin: tt.dhuhr, iqamah: Math.max(parseHM(S.jumuah.iqamah) ?? tt.dhuhr, tt.dhuhr) } : { key: 'dhuhr', begin: tt.dhuhr, iqamah: iq('dhuhr', tt.dhuhr) },
    ...['asr', 'maghrib', 'isha'].map(k => ({ key: k, begin: tt[k], iqamah: iq(k, tt[k]) })),
  ];
  return { t: tt, list };
}
function todayTimes() {
  const z = zonedNow(S.location.tz);
  return { z, ...timesFor(z.y, z.m, z.d), nowH: z.h + z.mi / 60 + z.s / 3600 };
}
function nextInfo(d) {
  const active = d.list.find(p => p.iqamah != null && d.nowH >= p.begin && d.nowH < p.iqamah);
  if (active) return { p: active, iq: true, at: active.iqamah, remain: (active.iqamah - d.nowH) * 3600 };
  const nx = d.list.find(p => p.begin > d.nowH);
  if (nx) return { p: nx, at: nx.begin, remain: (nx.begin - d.nowH) * 3600 };
  const tm = new Date(Date.UTC(d.z.y, d.z.m - 1, d.z.d + 1));
  const f = timesFor(tm.getUTCFullYear(), tm.getUTCMonth() + 1, tm.getUTCDate()).list[0];
  return { p: f, at: f.begin, remain: (24 - d.nowH + f.begin) * 3600, tomorrow: true };
}
function hm(hours) {
  if (hours == null || isNaN(hours)) return { t: '--:--', ap: '' };
  const mins = ((Math.round(hours * 60) % 1440) + 1440) % 1440;
  let H = Math.floor(mins / 60); const M = mins % 60;
  if (S.display.clock24) return { t: digits(`${pad(H)}:${pad(M)}`), ap: '' };
  const ap = LANGS[I18N.lang].ampm[H < 12 ? 0 : 1]; H = H % 12 || 12;
  return { t: digits(`${H}:${pad(M)}`), ap };
}
// isolate "12:05 PM" as a left-to-right run so Urdu/Arabic text doesn't turn it into "PM 12:05"
const fmt = x => { const f = hm(x); return f.ap ? `⁦${f.t} ${f.ap}⁩` : f.t; };
const fmtShort = x => hm(x).t;
function countdown(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const H = Math.floor(sec / 3600), M = Math.floor(sec % 3600 / 60), s = sec % 60;
  return digits(H ? `${H}:${pad(M)}:${pad(s)}` : `${pad(M)}:${pad(s)}`);
}

/* ───────────── pages & navigation ───────────── */
const PAGES = {
  remote: [null, () => vRemote()],
  menu: ['menu', () => vMenu()],
  quran: ['quran', () => vQuran(), () => icBtn('icon-btn', 'grid', t('aLibraryOnTv'), () => { quran('library'); toast(t('aSent')); })],
  message: ['aShowMsg', () => vMessage()],
  iqamah: ['tabIqamah', () => vIqamah()],
  location: ['aLocCalc', () => vLocation()],
  messages: ['announcements', () => vMessages()],
  qr: ['tabQr', () => vQr()],
  sounds: ['tabSounds', () => vSounds()],
  display: ['tabDisplay', () => vDisplay()],
  language: ['tabLanguage', () => vLanguage()],
  system: ['aSecurity', () => vSystem()],
  app: ['aApp', () => vApp()],
};
function go(p) {
  if (p === page) return;
  page = p;
  history.pushState({ p }, '');
  render();
  window.scrollTo(0, 0);
}
function goBack() {
  if (history.state?.p && history.state.p !== 'remote') history.back();
  else { page = 'remote'; render(); }
}
window.addEventListener('popstate', e => { page = e.state?.p || 'remote'; if (S && !$('#main').hidden) { render(); window.scrollTo(0, 0); } });

function render() {
  applyLang();
  const root = $('#main');
  const [title, view, right] = PAGES[page] || PAGES.remote;
  document.body.classList.toggle('on-remote', page === 'remote');
  root.innerHTML = '';
  if (page === 'remote') root.append(view());
  else {
    root.append(
      h('header', { class: 'pg-top' },
        icBtn('icon-btn', 'back', t('back'), goBack, { html: ic('back', 'flip') }),
        h('div', { class: 'pg-title' }, t(title)),
        right ? right() : h('i', { class: 'dot' })),
      h('main', { class: 'pg pg-' + page }, ...view()));
  }
  updateLive();
}

/* ───────────── live state from the TV ───────────── */
const SCREEN_NAMES = { home: 'display', menu: 'aTvMenu', quran: 'quran', timetable: 'timetable', settings: 'settings', connect: 'phone', event: 'aPrayerScreen', setup: 'aSetup' };
function screenLabel() {
  if (!live) return t('aOffline');
  if (TV.flash) return t('aMessageOn');
  const k = SCREEN_NAMES[TV.screen];
  return k ? t(k) : '';
}
let geoAsked = false, geoPrev = 0; // waiting for the TV to report a location lookup
function updateLive() {
  if (!S) return;
  $$('.dot').forEach(d => d.classList.toggle('on', live));
  const ts = $('#tvScreen'); if (ts) ts.textContent = screenLabel();
  $$('#seg [data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === TV.screen));
  renderCtx(); renderStrip();
  if (page === 'quran') { renderQNow(); $$('#qlist .qi').forEach(el => el.classList.toggle('cur', !!TV.quran?.reader && +el.dataset.n === TV.quran.surah)); }
  if (geoAsked && TV.geo && TV.geo.t !== geoPrev) { geoAsked = false; toast(TV.geo.ok ? (TV.geo.source === 'ip' ? t('aLocApprox') : t('aLocSet')) : TV.geo.kept ? t('aLocKept') : t('aLocFailed')); }
}

/* ───────────── remote (main page — fits one screen) ───────────── */
const SCREENS = [['home', 'display', 'display'], ['quran', 'quran', 'quran'], ['timetable', 'timetable', 'calendar'], ['menu', 'aTvMenu', 'grid']];
/* press-and-hold repeats, like a real remote */
function hold(el, fn) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); el.classList.remove('press'); };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    e.preventDefault();
    el.classList.add('press');
    fn();
    t1 = setTimeout(() => { t2 = setInterval(fn, 150); }, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => el.addEventListener(ev, stop));
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
}
function vRemote() {
  const dir = (cls, k, label) => { const b = h('button', { class: 'pd ' + cls, type: 'button', 'aria-label': label, html: ic(cls) }); hold(b, () => key(k)); return b; };
  const ok = h('button', { class: 'pd ok', type: 'button', 'aria-label': 'OK' }, 'OK');
  hold(ok, () => key('Enter'));
  return h('div', { class: 'rm' },
    h('header', { class: 'rm-top' },
      h('div', { class: 'who' },
        h('b', { dir: 'auto' }, S.masjid?.name || 'Masjid OS'),
        h('span', { class: 'tvline' }, h('i', { class: 'dot' }), h('span', { id: 'tvScreen' }))),
      icBtn('icon-btn', 'stop', t('aStopAudio'), () => { buzz(); action('stopAll', {}, t('aSent')); })),
    h('section', { class: 'ctx', id: 'ctx' }),
    h('div', { class: 'strip', id: 'strip' }),
    h('nav', { class: 'seg', id: 'seg' }, SCREENS.map(([id, label, icon]) => ibtn('', icon, t(label), () => {
      buzz();
      TV.screen = id; if (TV.quran) TV.quran.reader = false;
      updateLive();
      action('show', { screen: id });
    }, { 'data-s': id }))),
    h('div', { class: 'pad-area' },
      h('div', { class: 'side' }, ibtn('sb', 'undo', t('back'), () => key('Escape'))),
      h('div', { class: 'pad', dir: 'ltr' }, dir('up', 'ArrowUp', 'Up'), dir('left', 'ArrowLeft', 'Left'), ok, dir('right', 'ArrowRight', 'Right'), dir('down', 'ArrowDown', 'Down')),
      h('div', { class: 'side' }, ibtn('sb', 'playpause', t('aPlayPause'), () => key('MediaPlayPause')))),
    h('nav', { class: 'dock' },
      ibtn('', 'search', t('quran'), () => go('quran')),
      ibtn('', 'message', t('message'), () => go('message')),
      ibtn('', 'clock', t('iqamah'), () => go('iqamah')),
      ibtn('', 'menu', t('menu'), () => go('menu'))));
}

/* the card under the header follows the TV: Quran player, timetable month, or the next prayer */
let ctxSig = '';
function renderCtx() {
  const box = $('#ctx');
  if (!box) return;
  const q = TV.quran;
  if (TV.screen === 'quran' && q?.reader && (q.surah || q.loading)) {
    const n = q.surah || q.loading;
    const sig = JSON.stringify(['q', q, I18N.lang, !!META]);
    if (sig === ctxSig) return;
    ctxSig = sig;
    const ayah = q.playAyah || q.ayah;
    box.className = 'ctx ctx-q';
    box.onclick = null;
    box.innerHTML = '';
    box.append(
      h('button', { class: 'cq-info', type: 'button', onclick: () => go('quran') },
        h('span', { class: 'cq-k' }, t('aOnTvNow') + (q.playing ? ' · ▶' : '')),
        h('b', {}, `${digits(n)}. ${surahName(n)}`, h('span', { class: 'ar' }, surahAr(n))),
        h('small', {}, q.surah ? (q.bism ? t('bismillah') : t('ayahOf', { n: digits(ayah), m: digits(q.count) })) : t('loadingX', { x: surahName(n) }))),
      h('div', { class: 'cq-ctrl', dir: 'ltr' },
        icBtn('cbtn', 'prev', 'Previous ayah', () => quran('prev')),
        icBtn('cbtn big', q.playing ? 'pause' : 'play', q.playing ? t('pause') : t('play'), () => quran('toggle')),
        icBtn('cbtn', 'next', 'Next ayah', () => quran('next'))));
    return;
  }
  if (TV.screen === 'timetable' && TV.tt?.title) {
    const sig = JSON.stringify(['tt', TV.tt.title, I18N.lang]);
    if (sig === ctxSig) return;
    ctxSig = sig;
    box.className = 'ctx ctx-tt';
    box.onclick = null;
    box.innerHTML = '';
    box.append(
      icBtn('cbtn', 'chevL', 'Previous month', () => { buzz(); action('timetable', { op: 'prev' }); }, { html: ic('chevL', 'flip') }),
      h('div', { class: 'tt-t' }, h('small', {}, t('timetable')), h('b', {}, TV.tt.title)),
      icBtn('cbtn', 'chev', 'Next month', () => { buzz(); action('timetable', { op: 'next' }); }, { html: ic('chev', 'flip') }));
    return;
  }
  // next prayer — refreshed every second
  ctxSig = '';
  const d = todayTimes(), nx = nextInfo(d), now = hm(d.nowH);
  const label = nx.iq ? t('iqamah') : nx.tomorrow ? t('nextTomorrow') : nx.p.key === 'sunrise' ? pn('sunrise') : t('nextPrayer');
  box.className = 'ctx ctx-p';
  box.onclick = () => go('iqamah');
  box.innerHTML = `<div class="cp-now" dir="ltr">${now.t}${now.ap ? `<small>${esc(now.ap)}</small>` : ''}</div>
    <div class="cp-next"><small>${esc(label)}</small><b>${esc(nx.iq ? t('iqamahOf', { p: pn(nx.p.key) }) : pn(nx.p.key))} · ${esc(fmt(nx.at))}</b>
    <span>${esc(t('inTime', { t: countdown(nx.remain) }))}</span></div>`;
}
let stripSig = '';
function renderStrip() {
  const el = $('#strip');
  if (!el) return;
  const d = todayTimes(), nx = nextInfo(d);
  const list = d.list.filter(p => p.key !== 'sunrise');
  const sig = [list.map(p => fmtShort(p.begin) + fmtShort(p.iqamah)).join(), nx.p.key, nx.tomorrow, I18N.lang, Math.floor(d.nowH * 60)].join('|');
  if (sig === stripSig) return;
  stripSig = sig;
  el.innerHTML = list.map(p => {
    const on = p.key === nx.p.key;
    return `<div class="sp${on ? ' on' : !nx.tomorrow && p.begin < d.nowH ? ' past' : nx.tomorrow ? ' past' : ''}"><span>${esc(pn(p.key))}</span><b dir="ltr">${esc(fmtShort(p.begin))}</b><i dir="ltr">${p.iqamah != null ? esc(fmtShort(p.iqamah)) : ''}</i></div>`;
  }).join('');
}

/* ───────────── menu (everything that isn't needed every day) ───────────── */
function vMenu() {
  const d = todayTimes(), nx = nextInfo(d), L = S.location;
  const item = (pg, icon, title, sub) => h('button', { class: 'mi', type: 'button', onclick: () => go(pg) },
    h('span', { class: 'mi-ic', html: ic(icon) }),
    h('span', { class: 'mi-t' }, h('b', {}, title), sub ? h('small', { dir: 'auto' }, sub) : null),
    h('span', { class: 'mi-go', html: ic('chev', 'flip') }));
  const anns = S.content.announcements.filter(a => (a.text || '').trim()).length;
  const SN = S.sounds;
  return [
    h('div', { class: 'card list' },
      item('quran', 'search', t('aFindQuran'), `${t('surah')} · ${t('juzPara')} · ${t('readingOptions')}`),
      item('message', 'message', t('aShowMsg'), t('aShowMsgH'))),
    h('h3', {}, t('tabMasjid')),
    h('div', { class: 'card list' },
      item('iqamah', 'clock', t('tabIqamah'), `${nx.iq ? t('iqamahOf', { p: pn(nx.p.key) }) : pn(nx.p.key)} · ${fmt(nx.at)}`),
      item('location', 'pin', t('aLocCalc'), `${L.place || L.city || t('customCoords')} · ${PrayTimes.methods[S.calc.method]?.name || ''}`),
      item('messages', 'megaphone', t('announcements'), `${digits(anns)} · ${t('ticker')} ${S.home.ticker ? '✓' : t('off')}`),
      item('qr', 'qr', t('tabQr'), S.qr.items.map(q => q.title).filter(Boolean).join(', ') || digits(S.qr.items.length)),
      item('sounds', 'sound', t('tabSounds'), `${t('soundAdhan')} ${SN.adhan?.on ? '✓' : t('off')} · ${digits(Math.round((+SN.volume || 0) * 100))}%`)),
    h('h3', {}, t('aScreenGroup')),
    h('div', { class: 'card list' },
      item('display', 'display', t('tabDisplay'), [S.masjid.name, S.display.theme === 'light' ? t('light') : t('dark')].filter(Boolean).join(' · ')),
      item('language', 'globe', t('tabLanguage'), LANGS[S.language.ui]?.name || ''),
      item('system', 'lock', t('aSecurity'), t('aChangePin')),
      item('app', 'phone', t('aInstall'), isApp() ? t('aInstalled') : t('aInstallH'))),
    h('h3', {}, t('aTvGroup')),
    h('div', { class: 'btns' },
      ibtn('btn', 'stop', t('aStopAudio'), () => action('stopAll', {}, t('aSent'))),
      ibtn('btn', 'reload', t('aReload'), () => action('reload', {}, t('aSent')))),
  ];
}

/* ───────────── message to the screen ───────────── */
let draft = '', msgMins = 5;
function vMessage() {
  const msg = h('textarea', { class: 'input', placeholder: t('annPlaceholder'), dir: 'auto', rows: 3 });
  msg.value = draft;
  msg.addEventListener('input', () => { draft = msg.value; });
  const durs = h('div', { class: 'chips' });
  [2, 5, 10, 15, 30, 60].forEach(n => durs.append(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(n === msgMins), onclick: e => {
    msgMins = n; $$('.chip', durs).forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget)));
  } }, t('aMinN', { n: digits(n) }))));
  const sendIt = text => { if (text.trim()) { buzz(); action('message', { text: text.trim(), minutes: msgMins }, t('aSent')); } };
  return [
    card(
      h('div', { class: 'row col' }, h('div', { class: 'lbl' }, h('small', {}, t('aShowMsgH'))), msg),
      h('div', { class: 'row col' }, h('div', { class: 'lbl' }, h('b', {}, t('aFor'))), durs),
      h('div', { class: 'btns' },
        ibtn('btn primary', 'send', t('aSend'), () => sendIt(msg.value)),
        h('button', { class: 'btn', type: 'button', onclick: () => action('clearMessage', {}, t('aSent')) }, t('aClear')))),
    h('h3', {}, t('aQuickMsgs')),
    h('div', { class: 'card list' }, ['aMsgSilence', 'aMsgJamaat', 'aMsgDua'].map(k => h('button', { class: 'mi', type: 'button', onclick: () => sendIt(tvT(k)) },
      h('span', { class: 'mi-t' }, h('b', { dir: 'auto' }, tvT(k))), h('span', { class: 'mi-go accent', html: ic('send') })))),
  ];
}

/* ───────────── Quran: search, browse and control the TV reader ───────────── */
let META = null, qQuery = '', qTab = 'surah';
const surahName = n => SURAHS[n - 1]?.[0] || '';
const surahAr = n => (META?.[n - 1]?.name || '').replace(/^سُورَةُ\s*/, '');
function loadMeta() {
  if (META) return;
  try { META = JSON.parse(store('mos.surahMeta') || 'null'); } catch {}
  if (META?.length === 114) return;
  META = null;
  fetch('https://api.alquran.cloud/v1/surah').then(r => r.json()).then(j => {
    if (j?.data?.length !== 114) return;
    META = j.data.map(m => ({ name: m.name, en: m.englishName, mean: m.englishNameTranslation, rev: m.revelationType }));
    store('mos.surahMeta', JSON.stringify(META));
    ctxSig = ''; updateLive();
    if (page === 'quran' && !typingNow()) renderQList();
  }).catch(() => {});
}
const latinDigits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const AR_MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
const arNorm = s => s.replace(AR_MARKS, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/[ةہۃ]/g, 'ه')
  .replace(/^\s*(سوره|سورت)\s*/, '').replace(/\s+/g, '').replace(/^ال/, '');
/* "Al-Fatihah", "fatiha", "Yaseen", "Ya-Sin", "baqra" all meet in the middle */
const latNorm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^\s*(surah|surat|sura)\s+/, '').replace(/[^a-z]/g, '')
  .replace(/^al(?=[a-z]{3})/, '').replace(/^a(sh|dh|th|[dnrstz])(?=\1)/, '')
  .replace(/ee/g, 'i').replace(/oo|ou/g, 'u').replace(/y/g, 'i').replace(/(.)\1+/g, '$1').replace(/h$/, '');
function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function matchScore(q, n) {
  if (!q || !n) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 85;
  if (n.includes(q)) return 65;
  if (q.length >= 4) {
    if (lev(q, n) <= (q.length >= 7 ? 2 : 1)) return 55;
    if (lev(q, n.slice(0, q.length)) <= 1) return 45;
  }
  return 0;
}
function parseQuery(q) {
  const a = latinDigits(q).trim(), out = {};
  let m = /^(\d{1,3})\s*[:.\/\-\s]\s*(\d{1,3})$/.exec(a);
  if (m && +m[1] >= 1 && +m[1] <= 114 && +m[2] >= 1 && +m[2] <= SURAHS[+m[1] - 1][1]) out.ref = { s: +m[1], a: +m[2] };
  m = /^(?:juz|juzz|para|parah|paara|sipara|siparah|j|p|پارہ|پارا|سپارہ|جزء|الجزء|जुज़|पारा)\s*(\d{1,2})$/i.exec(a);
  if (m && +m[1] >= 1 && +m[1] <= 30) out.juz = +m[1];
  if (!out.ref && !out.juz && a.replace(/[\d\s:.\-\/]/g, '').length >= 3) out.words = true;
  return out;
}
function rankSurahs(q) {
  const a = latinDigits(q).trim();
  const num = /^\d{1,3}$/.test(a) ? +a : 0;
  const isAr = /[؀-ۿ]/.test(a);
  const qn = isAr ? arNorm(a) : latNorm(a), ql = a.toLowerCase();
  const out = [];
  for (let i = 0; i < 114; i++) {
    const n = i + 1, m = META?.[i];
    let sc = 0;
    if (num) sc = n === num ? 120 : String(n).startsWith(a) ? 30 : 0;
    else if (isAr) sc = m ? matchScore(qn, arNorm(m.name)) : 0;
    else {
      sc = Math.max(matchScore(qn, latNorm(SURAHS[i][0])), m ? matchScore(qn, latNorm(m.en)) : 0);
      const mean = (m?.mean || '').toLowerCase();
      if (ql.length >= 3 && mean.includes(ql)) sc = Math.max(sc, mean.startsWith(ql) || mean.includes(' ' + ql) ? 60 : 40);
    }
    if (sc > 0) out.push([sc, n]);
  }
  return out.sort((x, y) => y[0] - x[0] || x[1] - y[1]).map(x => x[1]);
}
function openOnTv(s, a = 1, play = false) {
  buzz();
  quran('open', { surah: s, ayah: a, play });
  toast(t('aOpening', { x: surahName(s) + (a > 1 ? ' ' + digits(`${s}:${a}`) : '') }));
  TV.screen = 'quran';
  TV.quran = { ...(TV.quran || {}), reader: true, loading: s, surah: 0, playing: false, playAyah: 0 };
  updateLive();
}

function vQuran() {
  loadMeta();
  const input = h('input', { class: 'input search', type: 'search', placeholder: t('aQuranSearchPh'), dir: 'auto', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  input.value = qQuery;
  const clear = icBtn('qs-x', 'close', t('aClear'), () => { qQuery = ''; input.value = ''; clear.hidden = true; renderQList(); input.focus(); });
  clear.hidden = !qQuery;
  input.addEventListener('input', () => {
    qQuery = input.value; clear.hidden = !qQuery;
    if (qTab === 'opts') { qTab = 'surah'; renderQTabs(); }
    renderQList();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  queueMicrotask(() => { renderQTabs(); renderQList(); });
  return [
    h('div', { class: 'qnow card', id: 'qnow' }),
    h('div', { class: 'qsearch' }, h('span', { class: 'qs-ic', html: ic('search') }), input, clear),
    h('nav', { class: 'seg tabs', id: 'qtabs' }),
    h('div', { id: 'qlist' }),
  ];
}
let qnowSig = '';
function renderQNow() {
  const box = $('#qnow');
  if (!box) return;
  const q = TV.quran || {};
  const open = TV.screen === 'quran' && q.reader && (q.surah || q.loading);
  const sig = JSON.stringify([open, q, S.quran?.tajweed, S.quran?.translation, S.quran?.last, I18N.lang, !!META]);
  if (sig === qnowSig) return;
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // don't wipe what is being typed
  qnowSig = sig;
  box.innerHTML = '';
  if (!open) {
    box.append(h('p', { class: 'muted' }, t('aNotReading')));
    const last = S.quran?.last;
    if (last?.s) box.append(ibtn('btn block primary', 'quran', `${t('continueReading')} · ${surahName(last.s)} ${digits(`${last.s}:${last.a}`)}`, () => openOnTv(last.s, last.a)));
    return;
  }
  const n = q.surah || q.loading, ayah = q.playAyah || q.ayah;
  const Q = S.quran || {};
  const qchip = (label, k) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!Q[k]) }, label);
    b.onclick = () => { Q[k] = !Q[k]; b.setAttribute('aria-pressed', String(Q[k])); quran('set', { key: k, value: Q[k] }); };
    return b;
  };
  const gi = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: 1, max: q.count || 286, placeholder: q.count ? `1–${digits(q.count)}` : '' });
  box.append(...[
    h('div', { class: 'qn-head' },
      h('div', { class: 'qn-t' },
        h('small', { class: 'k' }, t('aOnTvNow') + (q.playing ? ' · ▶' : '')),
        h('b', {}, `${digits(n)}. ${surahName(n)}`),
        h('small', {}, q.surah ? (q.bism ? t('bismillah') : t('ayahOf', { n: digits(ayah), m: digits(q.count) })) : t('loadingX', { x: surahName(n) }))),
      h('div', { class: 'qn-ar' }, surahAr(n))),
    h('div', { class: 'qn-ctrl', dir: 'ltr' },
      icBtn('cbtn', 'skipPrev', t('aPrevSurah'), () => quran('surah', { delta: -1 }), { disabled: n <= 1 }),
      icBtn('cbtn', 'prev', 'Previous ayah', () => quran('prev')),
      icBtn('cbtn big', q.playing ? 'pause' : 'play', q.playing ? t('pause') : t('play'), () => quran('toggle')),
      icBtn('cbtn', 'next', 'Next ayah', () => quran('next')),
      icBtn('cbtn', 'skipNext', t('aNextSurah'), () => quran('surah', { delta: 1 }), { disabled: n >= 114 })),
    h('div', { class: 'qn-opts' },
      qchip(t('tajweed'), 'tajweed'), qchip(t('translation'), 'translation'),
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!q.scrolling), onclick: () => quran('scroll') }, t('autoScroll')),
      ibtn('chip', 'stop', t('aStopAudio'), () => quran('stop'))),
    q.scrolling ? h('div', { class: 'qn-speed' },
      h('span', {}, t('speed')),
      icBtn('cbtn sm', 'minus', '−', () => quran('speed', { delta: -1 })),
      h('b', {}, digits(q.speed || 3)),
      icBtn('cbtn sm', 'plus', '+', () => quran('speed', { delta: 1 }))) : null,
    q.playAyah || q.bism ? h('div', { class: 'qn-speed' },
      h('span', {}, t('recSpeed')),
      icBtn('cbtn sm', 'minus', t('slower'), () => quran('rate', { delta: -1 })),
      h('button', { class: 'chip', type: 'button', 'aria-label': t('resetSpeed'), onclick: () => quran('rate', { delta: 0 }) }, digits(String(q.rate || 1)) + '×'),
      icBtn('cbtn sm', 'plus', t('faster'), () => quran('rate', { delta: 1 }))) : null,
    h('form', { class: 'qn-goto', onsubmit: e => {
      e.preventDefault();
      const v = +latinDigits(gi.value);
      if (v >= 1) { quran('goto', { ayah: Math.min(v, q.count || v) }); gi.value = ''; gi.blur(); }
    } }, h('label', {}, t('aGoAyah')), gi, h('button', { class: 'btn small', type: 'submit' }, t('aGo')))].filter(Boolean));
}
function renderQTabs() {
  const nav = $('#qtabs');
  if (!nav) return;
  nav.innerHTML = '';
  for (const [id, label] of [['surah', t('surah')], ['juz', t('juzPara')], ['opts', t('readingOptions')]]) {
    nav.append(h('button', { type: 'button', class: qTab === id ? 'on' : '', onclick: () => { qTab = id; renderQTabs(); renderQList(); } }, label));
  }
}
function surahItem(n) {
  const m = META?.[n - 1];
  const info = [m && I18N.lang === 'en' ? m.mean : null, t('ayahsN', { n: digits(SURAHS[n - 1][1]) }), m ? (m.rev === 'Meccan' ? t('makki') : t('madani')) : null].filter(Boolean).join(' · ');
  return h('div', { class: 'qi' + (TV.quran?.reader && TV.quran.surah === n ? ' cur' : ''), 'data-n': n },
    h('button', { class: 'qi-main', type: 'button', onclick: () => openOnTv(n, 1) },
      h('span', { class: 'qi-num' }, digits(n)),
      h('span', { class: 'qi-mid' }, h('b', {}, SURAHS[n - 1][0]), h('small', {}, info)),
      h('span', { class: 'qi-ar' }, surahAr(n))),
    icBtn('qi-play', 'play', t('aPlayHere'), () => openOnTv(n, 1, true)));
}
function jumpItem(numText, title, sub, s, a) {
  return h('div', { class: 'qi hit' },
    h('button', { class: 'qi-main', type: 'button', onclick: () => openOnTv(s, a) },
      h('span', { class: 'qi-num' }, numText), h('span', { class: 'qi-mid' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'qi-ar' }, surahAr(s))),
    icBtn('qi-play', 'play', t('aPlayHere'), () => openOnTv(s, a, true)));
}
const juzItem = i => { const [s, a, name] = JUZ[i]; return jumpItem(digits(i + 1), `${t('juzN', { n: digits(i + 1) })} · ${name}`, t('startsAt', { s: `${surahName(s)} ${digits(`${s}:${a}`)}` }), s, a); };
function renderQList() {
  const box = $('#qlist');
  if (!box) return;
  box.innerHTML = '';
  if (qTab === 'opts') { box.append(...readingOptions()); return; }
  const q = qQuery.trim();
  const list = h('div', { class: 'card list' });
  if (qTab === 'juz') {
    const num = +latinDigits(q).replace(/\D/g, '');
    JUZ.forEach((j, i) => { if (!q || num === i + 1 || latNorm(j[2]).includes(latNorm(q))) list.append(juzItem(i)); });
    box.append(list.childNodes.length ? list : h('p', { class: 'muted center' }, t('aNoResults')));
    return;
  }
  const P = parseQuery(q);
  if (P.ref) list.append(jumpItem(digits(`${P.ref.s}:${P.ref.a}`), surahName(P.ref.s), t('ayahN', { n: digits(P.ref.a) }), P.ref.s, P.ref.a));
  if (P.juz) list.append(juzItem(P.juz - 1));
  const last = S.quran?.last;
  if (!q && last?.s) list.append(jumpItem('↺', t('continueReading'), `${surahName(last.s)} · ${t('ayahN', { n: digits(last.a) })}`, last.s, last.a));
  (q ? rankSurahs(q) : SURAHS.map((_, i) => i + 1)).forEach(n => list.append(surahItem(n)));
  if (list.childNodes.length) box.append(list);
  if (P.words) {
    box.append(h('h3', { id: 'wsHead' }, t('aInText')), h('div', { id: 'wsBox' }));
    wordSearch(q);
  } else if (!list.childNodes.length) box.append(h('p', { class: 'muted center' }, t('aNoResults')));
}

/* word search in the Arabic text or a translation (api.alquran.cloud, from the phone's own connection) */
let ws = { q: '', loading: false, items: null, count: 0, err: false }, wsT = null, wsTok = 0;
const arSearchForm = q => q.replace(AR_MARKS, '').replace(/ی/g, 'ي').replace(/ک/g, 'ك').replace(/[ہۃ]/g, 'ه').trim();
function wsEditions(q) {
  const ed = S.quran?.edition || 'en.sahih';
  if (/[؀-ۿ]/.test(q)) {
    const urdu = /[ٹڈڑںےہھگچپژ]/.test(q) || /^ur\./.test(ed);
    return urdu ? [/^ur\./.test(ed) ? ed : 'ur.kanzuliman', 'quran-simple-clean'] : ['quran-simple-clean'];
  }
  if (/[ऀ-ॿ]/.test(q)) return ['hi.hindi'];
  return [/^(en|ms|id|tr|fr)\./.test(ed) ? ed : 'en.sahih'];
}
function wordSearch(q) {
  if (ws.q === q && !ws.err) return renderWS();
  clearTimeout(wsT);
  ws = { q, loading: true, items: null, count: 0, err: false };
  renderWS();
  const tok = ++wsTok;
  wsT = setTimeout(async () => {
    try {
      const res = await Promise.all(wsEditions(q).map(async ed => {
        const term = ed === 'quran-simple-clean' ? arSearchForm(q) : q;
        const r = await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(term)}/all/${ed}`);
        const j = await r.json().catch(() => ({}));
        return j.code === 200 && j.data ? j.data : { count: 0, matches: [] };
      }));
      if (tok !== wsTok) return;
      const seen = new Set(), items = [];
      let count = 0;
      for (const d of res) {
        count += d.count || 0;
        for (const m of d.matches || []) {
          if (seen.has(m.number)) continue;
          seen.add(m.number);
          items.push({ s: m.surah.number, a: m.numberInSurah, text: m.text, ed: m.edition?.identifier });
        }
      }
      items.sort((x, y) => x.s - y.s || x.a - y.a);
      ws = { q, loading: false, items, count, err: false };
    } catch {
      if (tok !== wsTok) return;
      ws = { q, loading: false, items: null, count: 0, err: true };
    }
    renderWS();
  }, 600);
}
function highlight(text, q, ed) {
  const words = (ed === 'quran-simple-clean' ? arSearchForm(q) : q).split(/\s+/).filter(w => w.length >= 2);
  const s = esc(text);
  if (!words.length) return s;
  const re = new RegExp(words.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
  return s.replace(re, m => `<mark>${m}</mark>`);
}
function renderWS() {
  const box = $('#wsBox');
  if (!box) return;
  box.innerHTML = '';
  if (ws.loading) { box.append(h('p', { class: 'muted center' }, t('aSearching'))); return; }
  if (ws.err) { box.append(h('p', { class: 'muted center' }, t('aSearchNeedsNet'))); return; }
  if (!ws.items?.length) {
    if ($('#qlist .qi')) { $('#wsHead')?.remove(); box.remove(); } // surah names matched; no need to say the words didn't
    else box.append(h('p', { class: 'muted center' }, t('aNoResults')));
    return;
  }
  box.append(h('p', { class: 'muted' }, t('aMatchesN', { n: digits(ws.items.length) })));
  const list = h('div', { class: 'card list' });
  ws.items.slice(0, 100).forEach(it => list.append(h('button', { class: 'wi', type: 'button', onclick: () => openOnTv(it.s, it.a) },
    h('span', { class: 'wi-ref' }, `${surahName(it.s)} · ${digits(`${it.s}:${it.a}`)}`),
    h('span', { class: 'wi-text' + (/^ur\./.test(it.ed) ? ' ur' : it.ed === 'quran-simple-clean' ? ' ar' : ''), dir: 'auto', html: highlight(it.text, ws.q, it.ed) }))));
  box.append(list);
}

/* the TV reader's options — the same as its Options drawer */
const QFONTS = [['amiri', 'Amiri Quran'], ['scheherazade', 'Scheherazade'], ['naskh', 'Noto Naskh']];
function readingOptions() {
  const Q = S.quran || (S.quran = {});
  Q.rate ??= 1;
  const set = (k, v) => { Q[k] = v; quran('set', { key: k, value: v }); };
  const qsel = (label, k, options, hint) => {
    const el = h('select', { class: 'input' }, options.map(([v, l]) => h('option', { value: v }, l)));
    el.value = String(Q[k]);
    el.onchange = () => set(k, ['scale', 'leading', 'repeat', 'scrollSpeed', 'rate'].includes(k) ? +el.value : el.value);
    return row(label, el, hint);
  };
  const qtog = (label, k, hint) => {
    const el = h('button', { class: 'switch', type: 'button', 'aria-pressed': String(!!Q[k]) });
    el.onclick = () => { const v = !Q[k]; el.setAttribute('aria-pressed', String(v)); set(k, v); };
    return row(label, el, hint);
  };
  return [
    h('h3', {}, t('translation')),
    card(qtog(t('showTr'), 'translation'), qsel(t('language'), 'edition', TRANSLATIONS)),
    h('h3', {}, t('recitation')),
    card(
      qsel(t('reciter'), 'reciter', RECITERS.map(r => [r[0], I18N.lang === 'ar' || I18N.lang === 'ur' ? r[2] : r[1]])),
      qsel(t('repeatAyah'), 'repeat', [[1, t('off')], [2, t('timesN', { n: digits(2) })], [3, t('timesN', { n: digits(3) })], [5, t('timesN', { n: digits(5) })], [0, t('repLoop')]]),
      qtog(t('follow'), 'follow'),
      qtog(t('continueNext'), 'continueNext'),
      qsel(t('recSpeed'), 'rate', [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map(r => [r, digits(String(r)) + '×' + (r === 1 ? ' — ' + t('normalSpeed') : '')]))),
    h('h3', {}, t('tajScript')),
    card(
      qtog(t('tajColours'), 'tajweed'), qtog(t('guideBar'), 'legend'), qtog(t('waqfHi'), 'waqf'),
      qsel(t('font'), 'font', QFONTS),
      qsel(t('textSize'), 'scale', [[0.8, t('sizeS')], [1, t('sizeM')], [1.2, t('sizeL')], [1.4, t('sizeXL')], [1.7, t('sizeXXL')]]),
      qsel(t('lineSpacing'), 'leading', [[1, t('lsNormal')], [1.15, t('lsComf')], [1.3, t('lsSpac')]]),
      qsel(t('layout'), 'mode', [['ayah', t('layoutAyah')], ['mushaf', t('layoutMushaf')]])),
    h('h3', {}, t('autoScroll')),
    card(qsel(t('speed'), 'scrollSpeed', Array.from({ length: 10 }, (_, k) => [k + 1, digits(k + 1) + (k === 0 ? ' — ' + t('slowest') : k === 9 ? ' — ' + t('fastest') : '')]))),
  ];
}

/* ───────────── iqamah ───────────── */
function vIqamah() {
  const d = todayTimes(), nx = nextInfo(d);
  const table = h('table', { class: 'times' }, d.list.map(p => h('tr', { class: p.key === nx.p.key && !nx.tomorrow ? 'on' : '' },
    h('td', {}, pn(p.key)), h('td', {}, fmt(p.begin)), h('td', {}, p.iqamah != null ? fmt(p.iqamah) : ''))));
  const rows = PRAYERS5.map(k => {
    const c = S.iqamah[k];
    return card(
      row(pn(k), sel(`iqamah.${k}.mode`, [['offset', t('minAfter')], ['fixed', t('fixed')]], rerender)),
      c.mode === 'fixed' ? row(t('fixed'), inp(`iqamah.${k}.time`, 'time', {}, rerender)) : row(t('minAfter'), inp(`iqamah.${k}.offset`, 'number', { min: 0, max: 120, inputmode: 'numeric' }, rerender)));
  });
  return [
    h('h3', {}, t('today')), card(table),
    h('h3', {}, t('iqamahTimes')), ...rows,
    card(row(t('round'), sel('iqamah.round', [[0, t('noRound')], [5, t('nearestN', { n: 5 })], [10, t('nearestN', { n: 10 })], [15, t('nearestN', { n: 15 })]], rerender))),
    h('h3', {}, t('jumuah')),
    card(row(t('fridayJumuah'), tog('jumuah.enabled')), row(t('khutbahStarts'), inp('jumuah.khutbah', 'time')), row(t('jamaatIq'), inp('jumuah.iqamah', 'time'))),
  ];
}

/* ───────────── location (exact coordinates for exact times) ───────────── */
let placeQ = '', placeRes = null, placeBusy = false, pasteText = '';
const validTz = z => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
function applyLoc(r) {
  Object.assign(S.location, { lat: Geo.round(r.lat), lng: Geo.round(r.lng), city: '', place: r.place || '', source: r.source || 'manual', accuracy: r.accuracy || 0 });
  if (r.tz && validTz(r.tz)) S.location.tz = r.tz;
  placeRes = null; pasteText = '';
  save(); rerender(); toast(t('aLocSet'));
  if (!r.place) {
    const { lat, lng } = S.location;
    Geo.reverse(lat, lng, I18N.lang).then(name => {
      if (name && S.location.lat === lat && S.location.lng === lng && !S.location.place) { S.location.place = name; save(); if (page === 'location' && !typingNow()) rerender(); }
    });
  }
}
async function usePhone(btn) {
  btn.disabled = true;
  toast(t('aLocating'));
  try { applyLoc({ ...(await Geo.device()), tz: Geo.deviceTz() }); }
  catch (e) { toast(e?.code === 1 ? t('aLocDenied') : t('aLocFailed')); }
  btn.disabled = false;
}
async function usePaste(text) {
  text = String(text || '').trim();
  if (!text) return;
  const nameIn = u => { const m = /\/place\/([^/@?]+)/.exec(u); try { return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; } catch { return ''; } };
  const r = Geo.parse(text);
  if (r) return applyLoc({ ...r, place: nameIn(text), source: 'map', tz: Geo.deviceTz() });
  const url = (/https?:\/\/\S+/.exec(text) || [])[0];
  if (url) {
    toast(t('aLocating'));
    const j = await api('/api/resolve', { method: 'POST', body: { url } }).catch(() => ({}));
    if (j.ok) return applyLoc({ lat: j.lat, lng: j.lng, place: nameIn(url), source: 'map', tz: Geo.deviceTz() });
  }
  toast(t('aLinkNotRead'));
}
async function placeSearch(q) {
  q = q.trim();
  if (!q || placeBusy) return;
  placeQ = q; placeBusy = true; placeRes = null;
  renderPlaces();
  try { placeRes = await Geo.search(q, I18N.lang); } catch { placeRes = 'err'; }
  placeBusy = false;
  renderPlaces();
}
function renderPlaces() {
  const box = $('#placeRes');
  if (!box) return;
  box.innerHTML = '';
  if (placeBusy) return box.append(h('p', { class: 'muted' }, t('aSearching')));
  if (placeRes === 'err') return box.append(h('p', { class: 'muted' }, t('aSearchNeedsNet')));
  if (!placeRes) return;
  if (!placeRes.length) return box.append(h('p', { class: 'muted' }, t('aNoResults')));
  for (const p of placeRes) {
    box.append(h('button', { class: 'pr', type: 'button', onclick: () => applyLoc({ ...p, source: 'search', tz: Geo.deviceTz() }) },
      h('span', { class: 'pr-ic', html: ic('pin') }),
      h('span', { class: 'pr-t' }, h('b', { dir: 'auto' }, p.name), h('small', { dir: 'auto' }, p.detail))));
  }
}
function timezones() {
  let list = [];
  try { list = Intl.supportedValuesOf('timeZone'); } catch {}
  if (!list.length) list = [...new Set(CITIES.map(c => c[3]).concat('UTC'))];
  if (!list.includes(S.location.tz)) list.unshift(S.location.tz);
  return list.map(z => [z, z.replace(/_/g, ' ')]);
}
function vLocation() {
  const L = S.location, d = todayTimes();
  const where = L.place || L.city || t('customCoords');
  const note = L.source === 'ip' ? h('small', { class: 'warn' }, t('aLocApprox'))
    : L.source === 'device' && L.accuracy ? h('small', {}, t('aAccuracy', { n: digits(L.accuracy) })) : null;
  const out = [
    card(
      h('div', { class: 'loc-now' },
        h('span', { class: 'loc-ic', html: ic('pin') }),
        h('div', { class: 'loc-txt' }, h('b', { dir: 'auto' }, where), h('small', { dir: 'ltr' }, `${(+L.lat).toFixed(5)}, ${(+L.lng).toFixed(5)} · ${L.tz}`), note),
        h('a', { class: 'btn small', href: Geo.mapUrl(L.lat, L.lng), target: '_blank', rel: 'noopener', html: ic('ext') + `<span>${esc(t('aViewMap'))}</span>` })),
      h('div', { class: 'mini-times' }, d.list.map(p => h('div', {}, h('span', {}, pn(p.key)), h('b', {}, fmt(p.begin)))))),
  ];
  const near = Geo.nearest(+L.lat, +L.lng);
  if (near && near.km < 600 && (near.city[4] !== S.calc.method || near.city[5] !== S.calc.asr)) {
    out.push(h('div', { class: 'hint-bar' },
      h('span', {}, t('aMethodNear', { c: near.city[0], m: PrayTimes.methods[near.city[4]]?.name || near.city[4], a: near.city[5] === 'Hanafi' ? t('asrHanafi') : t('asrStandard') })),
      h('button', { class: 'btn small primary', type: 'button', onclick: () => { S.calc.method = near.city[4]; S.calc.asr = near.city[5]; save(); rerender(); } }, t('aApply'))));
  }

  const qi = h('input', { class: 'input', type: 'search', placeholder: t('aSearchPlacePh'), dir: 'auto', enterkeyhint: 'search', autocomplete: 'off' });
  qi.value = placeQ;
  const pi = h('input', { class: 'input', type: 'text', placeholder: '17.3850, 78.4867', dir: 'ltr', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
  pi.value = pasteText;
  pi.addEventListener('input', () => { pasteText = pi.value; });
  const phone = Geo.canDevice()
    ? row(t('aUsePhoneLoc'), ibtn('btn small primary', 'target', t('aUse'), e => usePhone(e.currentTarget)), t('aUsePhoneLocH'))
    : null;
  out.push(
    h('h3', {}, t('aFindLoc')),
    card(
      phone,
      row(t('aDetectTv'), ibtn('btn small' + (phone ? '' : ' primary'), 'tv', t('detectLoc'), () => { geoAsked = true; geoPrev = TV.geo?.t || 0; action('geolocate'); toast(t('aLocating')); }), t('aDetectTvH')),
      h('div', { class: 'row col' }, h('div', { class: 'lbl' }, h('b', {}, t('aSearchPlace'))),
        h('form', { class: 'inline-form', onsubmit: e => { e.preventDefault(); qi.blur(); placeSearch(qi.value); } }, qi, h('button', { class: 'btn primary', type: 'submit' }, t('aSearch'))),
        h('div', { id: 'placeRes', class: 'place-res' })),
      h('div', { class: 'row col' }, h('div', { class: 'lbl' }, h('b', {}, t('aPasteLoc')), h('small', {}, t('aPasteLocH'))),
        h('form', { class: 'inline-form', onsubmit: e => { e.preventDefault(); pi.blur(); usePaste(pi.value); } }, pi, h('button', { class: 'btn', type: 'submit' }, t('aUse')))),
      phone ? null : h('p', { class: 'note' }, t('aPhoneLocBlocked'))));
  queueMicrotask(renderPlaces);

  const manual = () => { Object.assign(S.location, { city: '', place: '', source: 'manual', accuracy: 0 }); rerender(); };
  const city = h('select', { class: 'input' }, h('option', { value: '' }, t('customCoords')), CITIES.map(c => h('option', { value: c[0] }, c[0])));
  city.value = CITIES.some(c => c[0] === L.city) ? L.city : '';
  city.onchange = () => {
    const c = CITIES.find(x => x[0] === city.value);
    if (!c) return;
    Object.assign(S.location, { city: c[0], lat: c[1], lng: c[2], tz: c[3], place: '', source: 'city', accuracy: 0 });
    S.calc.method = c[4]; S.calc.asr = c[5];
    save(); rerender();
  };
  S.masjid ??= {};
  out.push(
    h('h3', {}, t('placeLabel')),
    card(
      row(t('placeLabel'), inp('location.label', 'text', { placeholder: L.place || L.city || '', dir: 'auto' }, rerender), t('placeLabelH'), true),
      row(t('showPlace'), h('button', { class: 'switch', type: 'button', 'aria-pressed': String(S.masjid.showPlace !== false),
        onclick: e => { S.masjid.showPlace = S.masjid.showPlace === false; e.currentTarget.setAttribute('aria-pressed', String(S.masjid.showPlace)); save(); } }))));
  out.push(
    h('h3', {}, t('aCoords')),
    card(
      row(t('lat'), inp('location.lat', 'number', { step: 'any', inputmode: 'decimal' }, manual)),
      row(t('lng'), inp('location.lng', 'number', { step: 'any', inputmode: 'decimal' }, manual)),
      row(t('aElevation'), inp('location.elevation', 'number', { min: 0, max: 6000, inputmode: 'numeric' }, rerender), t('aElevationH')),
      row(t('tz'), sel('location.tz', timezones(), rerender)),
      row(t('aCityPreset'), city, t('cityH'))),
    h('h3', {}, t('method')),
    card(
      row(t('method'), sel('calc.method', Object.entries(PrayTimes.methods).map(([k, v]) => [k, v.name]), rerender), t('methodH')),
      ...(S.calc.method === 'Custom' ? [row(t('fajrAngle'), inp('calc.customFajr', 'number', { step: '0.1' }, rerender)), row(t('ishaAngle'), inp('calc.customIsha', 'number', { step: '0.1' }, rerender))] : []),
      row(t('asr'), sel('calc.asr', [['Standard', t('asrStandard')], ['Hanafi', t('asrHanafi')]], rerender), t('asrH')),
      row(t('highLat'), sel('calc.highLat', [['AngleBased', t('hlAngle')], ['NightMiddle', t('hlMid')], ['OneSeventh', t('hl7')], ['None', t('none')]], rerender), t('highLatH'))),
    h('h3', {}, t('fineTune')),
    card(...['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => row(pn(k), inp(`calc.adjust.${k}`, 'number', { min: -60, max: 60, inputmode: 'numeric' }, rerender)))));
  return out;
}

/* ───────────── announcements & home screen ───────────── */
function vMessages() {
  const anns = S.content.announcements;
  return [
    h('p', { class: 'muted lead' }, t('messagesH')),
    ...anns.map((a, i) => {
      const ta = h('textarea', { class: 'input', dir: 'auto', placeholder: t('annPlaceholder') }); ta.value = a.text;
      ta.addEventListener('change', () => { a.text = ta.value; save(); });
      return card(h('div', { class: 'row col' }, ta, h('div', {}, h('button', { class: 'btn small danger', type: 'button', onclick: () => { anns.splice(i, 1); save(); rerender(); } }, t('remove')))));
    }),
    h('button', { class: 'btn block', type: 'button', onclick: () => { anns.push({ text: '' }); save(); rerender(); } }, t('addAnn')),
    h('h3', {}, t('tabHome')),
    card(
      row(t('ticker'), tog('home.ticker'), t('tickerH')),
      row(t('ramadanCard'), sel('home.ramadan', [['auto', t('ramAuto')], ['always', t('always')], ['off', t('off')]])),
      row(t('sehriMargin'), inp('home.sehriMargin', 'number', { min: 0, max: 30, inputmode: 'numeric' }), t('sehriMarginH'))),
    h('h3', {}, t('onDisplay')),
    h('p', { class: 'muted lead' }, t('contentH')),
    card(
      row(t('sQuran'), tog('content.showAyah')),
      row(t('ayahMode'), sel('content.ayahMode', [['rotate', t('ayahRotate')], ['daily', t('ayahDaily')], ['random', t('ayahRandom')]]), null, true),
      row(t('ayahTr'), sel('content.translation', [['', t('noTranslation')], ...TRANSLATIONS])),
      row(t('hadith'), tog('content.showHadith')),
      row(t('islamicHistory'), tog('content.showHistory')),
      row(t('masail'), tog('content.showMasail'), t('masailH'))),
  ];
}

/* ───────────── donation & QR ───────────── */
function qrPreview(q) {
  if (q.type === 'image') return q.image ? `<img src="${esc(q.image)}" alt="">` : `<div class="qr-empty">${esc(t('noImage'))}</div>`;
  const p = q.type === 'upi' ? (q.upi ? `upi://pay?pa=${encodeURIComponent(q.upi.trim())}${q.payee ? `&pn=${encodeURIComponent(q.payee.trim())}` : ''}&cu=INR` : '') : (q.text || '').trim();
  if (!p) return '<div class="qr-empty">—</div>';
  return QR.svg(p, 2) || `<div class="qr-empty">${esc(t('qrTooLong'))}</div>`;
}
async function upload(file, kind) {
  toast(t('aUploading'));
  return api(`/api/upload?kind=${kind}&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file, raw: true });
}
function filePicker(accept, onFile) {
  const f = h('input', { type: 'file', accept, hidden: true });
  f.addEventListener('change', () => { if (f.files[0]) onFile(f.files[0]); });
  return f;
}
function vQr() {
  const items = S.qr.items;
  return [
    h('p', { class: 'muted lead' }, t('qrCodesH')),
    ...items.map((q, i) => {
      const base = `qr.items.${i}`;
      const picker = filePicker('image/*', async file => {
        const r = await upload(file, 'image');
        if (r.ok) { q.image = r.url; save(); rerender(); }
      });
      return card(
        h('div', { class: 'qr-prev', html: qrPreview(q) }),
        row(t('qrTitle'), inp(`${base}.title`, 'text', { dir: 'auto' })),
        row(t('qrNote'), inp(`${base}.note`, 'text', { dir: 'auto' })),
        row(t('qrType'), sel(`${base}.type`, [['upi', t('qrUpi')], ['text', t('qrLink')], ['image', t('qrImage')]], rerender)),
        ...(q.type === 'upi' ? [row(t('upiId'), inp(`${base}.upi`, 'text', { dir: 'ltr', placeholder: 'masjid@okaxis', autocapitalize: 'off' }, rerender)), row(t('payee'), inp(`${base}.payee`, 'text', {}, rerender))]
          : q.type === 'text' ? [row(t('qrLink'), inp(`${base}.text`, 'text', { dir: 'ltr', placeholder: 'https://', autocapitalize: 'off' }, rerender))]
          : [row(t('aUploadImage'), h('span', {}, picker, h('button', { class: 'btn small', type: 'button', onclick: () => picker.click() }, t('aUpload'))))]),
        row(t('qrShow'), sel(`${base}.show`, [['slide', t('qrSlide')], ['corner', t('qrCorner')], ['both', t('qrBoth')], ['off', t('off')]])),
        h('div', { class: 'btns' }, h('button', { class: 'btn danger', type: 'button', onclick: () => { items.splice(i, 1); save(); rerender(); } }, t('remove'))));
    }),
    h('button', { class: 'btn block primary', type: 'button', onclick: () => {
      items.push({ id: 'q' + Date.now().toString(36), title: '', note: '', type: 'upi', upi: '', payee: S.masjid.name, text: '', image: '', show: 'slide' });
      save(); rerender();
    } }, t('addQr')),
  ];
}

/* ───────────── sounds ───────────── */
function soundOpts() { return [...Sounds.list.map(([id, k]) => [id, t(k)]), ...S.sounds.custom.map(c => [c.url, '♪ ' + c.name])]; }
function soundCard(ev, titleKey, hintKey, { prayers = true, minutes = false } = {}) {
  const c = S.sounds[ev];
  const kids = [row(t(titleKey), tog(`sounds.${ev}.on`, rerender), t(hintKey))];
  if (c.on) {
    kids.push(row(t('sound'), sel(`sounds.${ev}.sound`, soundOpts())));
    kids.push(h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => Sounds.play(c.sound, { volume: S.sounds.volume, repeat: 1 }) }, '▶ ' + t('aTestPhone')),
      h('button', { class: 'btn small', type: 'button', onclick: () => action('sound', { event: ev }, t('aSent')) }, '▶ ' + t('aTestTv'))));
    if (minutes) kids.push(row(t('preMins'), inp(`sounds.${ev}.minutes`, 'number', { min: 1, max: 30, inputmode: 'numeric' })));
    kids.push(row(t('repeat'), sel(`sounds.${ev}.repeat`, [[1, t('once')], [2, t('timesN', { n: digits(2) })], [3, t('timesN', { n: digits(3) })]])));
    if (prayers) kids.push(h('div', { class: 'row col' }, h('div', { class: 'lbl' }, h('b', {}, t('forPrayers'))), h('div', { class: 'chips' }, PRAYERS5.map(k => chip(`sounds.${ev}.prayers.${k}`, pn(k))))));
  }
  return card(...kids);
}
function vSounds() {
  const picker = filePicker('audio/*', async file => {
    const r = await upload(file, 'sound');
    if (r.ok) { S.sounds.custom.push({ name: r.name, url: r.url }); save(); rerender(); }
    else toast(t(r.error === 'relay' ? 'aUploadPc' : 'aOffline'));
  });
  return [
    card(row(t('volume'), sel('sounds.volume', [0.2, 0.4, 0.6, 0.8, 1].map(v => [v, digits(Math.round(v * 100)) + '%']))),
      row(t('aStopAudio'), icBtn('btn small', 'stop', t('aStopAudio'), () => action('stopAll', {}, t('aSent'))))),
    soundCard('adhan', 'soundAdhan', 'soundAdhanH'),
    soundCard('pre', 'soundPre', 'soundPreH', { minutes: true }),
    soundCard('iqamah', 'soundIq', 'soundIqH'),
    soundCard('khutbah', 'soundKhutbah', 'soundKhutbahH', { prayers: false }),
    h('h3', {}, t('yourSounds')),
    h('p', { class: 'muted lead' }, t('yourSoundsH')),
    card(...S.sounds.custom.map((c, i) => row('♪ ' + c.name, h('span', { class: 'btns tight' },
      h('button', { class: 'btn small', type: 'button', onclick: () => Sounds.play(c.url, { volume: S.sounds.volume }) }, '▶'),
      h('button', { class: 'btn small', type: 'button', onclick: () => action('playFile', { url: c.url }, t('aSent')) }, 'TV'),
      h('button', { class: 'btn small danger', type: 'button', onclick: async () => { S.sounds.custom.splice(i, 1); save(); await api('/api/media/delete', { method: 'POST', body: { url: c.url } }).catch(() => {}); rerender(); } }, '✕')))),
      h('div', { class: 'btns' }, picker, h('button', { class: 'btn primary', type: 'button', onclick: () => picker.click() }, t('aUploadSound')))),
  ];
}

/* ───────────── display, language, system ───────────── */
function vDisplay() {
  return [
    h('h3', {}, t('tabMasjid')),
    card(row(t('masjidName'), inp('masjid.name', 'text', { dir: 'auto' })), row(t('subtitle'), inp('masjid.subtitle', 'text', { dir: 'auto' }))),
    h('h3', {}, t('tabDisplay')),
    card(
      row(t('theme'), sel('display.theme', [['dark', t('dark')], ['light', t('light')]])),
      row(t('accent'), sel('display.accent', [['gold', t('gold')], ['emerald', t('emerald')], ['teal', t('teal')], ['sand', t('sand')]])),
      row(t('clock24'), tog('display.clock24', rerender)),
      row(t('seconds'), tog('display.showSeconds')),
      row(t('slideSecs'), inp('display.slideSeconds', 'number', { min: 8, max: 120, inputmode: 'numeric' }))),
    h('h3', {}, t('prayerScreens')),
    card(
      row(t('adhanScreen'), tog('display.adhanScreen'), t('adhanScreenH')),
      row(t('adhanMins'), inp('display.adhanMinutes', 'number', { min: 1, max: 10, inputmode: 'numeric' })),
      row(t('countdownMins'), inp('display.iqamahCountdown', 'number', { min: 0, max: 20, inputmode: 'numeric' }), t('countdownH')),
      row(t('salahMins'), inp('display.salahMinutes', 'number', { min: 0, max: 30, inputmode: 'numeric' })),
      row(t('jumuahMins'), inp('display.jumuahMinutes', 'number', { min: 0, max: 45, inputmode: 'numeric' }))),
    h('h3', {}, t('datesCare')),
    card(
      row(t('hijriAdj'), sel('display.hijriAdjust', [-2, -1, 0, 1, 2].map(v => [v, (v > 0 ? '+' : '') + digits(v)])), t('hijriAdjH')),
      row(t('hijriMaghrib'), tog('display.hijriAtMaghrib')),
      row(t('nightDim'), tog('display.nightDim'), t('nightDimH')),
      row(t('burnIn'), tog('display.pixelShift'))),
  ];
}
function vLanguage() {
  const phoneLang = h('select', { class: 'input' }, h('option', { value: '' }, t('aSameAsTv')), Object.entries(LANGS).map(([k, v]) => h('option', { value: k }, v.name)));
  phoneLang.value = store('mos.lang') || '';
  phoneLang.onchange = () => { store('mos.lang', phoneLang.value || null); rerender(); };
  return [card(
    row(t('language'), sel('language.ui', Object.entries(LANGS).map(([k, v]) => [k, v.name]), v => {
      S.content.translation = { en: 'en.sahih', ur: 'ur.kanzuliman', hi: 'hi.hindi', ar: '' }[v] ?? S.content.translation; rerender();
    }), t('languageH')),
    row(t('numbers'), sel('language.digits', [['auto', t('numAuto')], ['latn', '0 1 2 3'], ['arab', '٠ ١ ٢ ٣'], ['arabext', '۰ ۱ ۲ ۳']], rerender)),
    row(t('aPhoneLang'), phoneLang))];
}
function vSystem() {
  const pinIn = h('input', { class: 'input', type: 'password', inputmode: 'numeric', maxlength: 8, placeholder: t('aNewPin') });
  return [
    h('h3', {}, t('aChangePin')),
    card(h('div', { class: 'row' }, pinIn, h('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const r = await api('/api/pin', { method: 'POST', body: { pin: pinIn.value.trim() } }).catch(() => ({}));
      if (r.ok) { PIN = pinIn.value.trim(); store('mos.pin', PIN); pinIn.value = ''; toast(t('pinSet')); } else toast(t('wrongPin'));
    } }, t('aSave')))),
    h('h3', {}, t('aTvGroup')),
    card(row(t('aReload'), ibtn('btn small', 'reload', t('aReload'), () => action('reload', {}, t('aSent'))))),
    h('button', { class: 'btn block', type: 'button', onclick: () => { store('mos.pin', null); store('mos.key', null); PIN = ''; KEY = ''; showLogin(); } }, t('aSignOut')),
  ];
}

/* ───────────── phone app (PWA) ───────────── */
let installEvt = null;
const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (page === 'app') rerender(); });
window.addEventListener('appinstalled', () => { installEvt = null; if (page === 'app') rerender(); });
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js', { scope: '/admin' }).catch(() => {});
function vApp() {
  const out = [h('div', { class: 'app-hero' }, h('img', { src: '/icons/icon-192.png', alt: '' }),
    h('div', {}, h('b', {}, 'Masjid Remote'), h('small', {}, t('aInstallH'))))];
  if (isApp()) return [...out, card(h('p', { class: 'app-step ok' }, '✓ ' + t('aInstalled')))];
  if (installEvt) {
    out.push(h('button', { class: 'btn primary block', type: 'button', onclick: async () => {
      installEvt.prompt();
      try { await installEvt.userChoice; } catch {}
      installEvt = null; rerender();
    } }, t('aInstallNow')));
    return out;
  }
  out.push(card(h('p', { class: 'app-step' }, isIOS() ? t('aInstallIos') : t('aInstallMenu'))));
  if (!window.isSecureContext && !isIOS()) {
    const url = location.origin;
    out.push(card(h('p', { class: 'app-step muted' }, t('aInstallHttp', { url })),
      h('div', { class: 'row' }, h('code', { class: 'app-url', dir: 'ltr' }, url),
        ibtn('btn small', 'copy', t('aCopy'), () => navigator.clipboard?.writeText(url).then(() => toast(t('aCopied'))).catch(() => {})))));
  }
  return out;
}

/* ───────────── no connection to the masjid screen ───────────── */
let retryT = null;
function showOffline(retry) {
  $('#main').hidden = true;
  document.body.classList.remove('on-remote');
  applyLang();
  const box = $('#login');
  box.hidden = false;
  box.innerHTML = '';
  box.append(h('div', { class: 'logo' }, 'مسجد'), h('h1', {}, t('aOfflineTitle')), h('p', {}, t(window.MOS_RELAY ? 'aOfflineRelayH' : 'aOfflineH')),
    h('button', { class: 'btn primary block', type: 'button', onclick: () => { buzz(); retry(); } }, t('aRetry')));
  clearTimeout(retryT);
  retryT = setTimeout(retry, 6000);
}
const reachable = async () => { try { return (await fetch('/api/info', { cache: 'no-store' })).ok; } catch { return false; } };

/* back from the background (phone unlocked, app reopened): reconnect and catch up */
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !S || $('#main').hidden) return;
  if (!es || es.readyState === 2) listen();
  try {
    const j = await api('/api/settings');
    if (j?.settings) { S = normalize(j.settings); if (!typingNow() && !pending) rerender(); }
    TV = (await api('/api/state')).state || TV; updateLive();
  } catch {}
});

/* ───────────── login / first PIN ───────────── */
async function showLogin(message) {
  $('#main').hidden = true;
  document.body.classList.remove('on-remote');
  const box = $('#login');
  box.hidden = false;
  let needsPin = false;
  try { needsPin = !(await (await fetch('/api/info', { cache: 'no-store' })).json()).hasPin; } catch {}
  applyLang();
  const input = h('input', { class: 'input pin', type: 'password', inputmode: 'numeric', maxlength: 8, autocomplete: 'off' });
  const err = h('div', { class: 'err' });
  const goIn = async () => {
    const pin = input.value.trim();
    if (needsPin) {
      const r = await fetch('/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) }).then(x => x.json()).catch(() => ({}));
      if (!r.ok) { err.textContent = t('aCreatePinH'); return; }
    } else {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) }).then(x => x.json()).catch(() => ({}));
      if (!r.ok) { err.textContent = t('wrongPin'); input.value = ''; return; }
    }
    PIN = pin; store('mos.pin', PIN);
    start();
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') goIn(); });
  box.innerHTML = '';
  box.append(h('div', { class: 'logo' }, 'مسجد'), h('h1', {}, needsPin ? t('aCreatePin') : (S?.masjid?.name || 'Masjid OS')),
    h('p', {}, needsPin ? t('aCreatePinH') : t('enterPin')), input, err,
    h('button', { class: 'btn primary block', type: 'button', onclick: goIn }, needsPin ? t('aSave') : t('aSignIn')),
    h('p', {}, t('aOrScan')));
  if (message) err.textContent = message;
  input.focus();
}

/* ───────────── live updates from the screen ───────────── */
let es = null;
const ignoringQuran = s => JSON.stringify({ ...s, quran: null });
function listen() {
  if (es) es.close();
  es = new EventSource('/api/events');
  es.onopen = () => {
    live = true; updateLive();
    api('/api/state').then(j => { if (j?.state) { TV = j.state; updateLive(); } }).catch(() => {});
  };
  es.onerror = () => { live = false; updateLive(); };
  es.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'state') { TV = m.state || {}; updateLive(); return; }
    if (m.type !== 'settings' || m.from === CLIENT || !m.settings) return;
    const before = ignoringQuran(S);
    S = normalize(m.settings);
    // the TV saves its reading position as it goes; that alone needs no redraw
    if (ignoringQuran(S) === before) { if (page === 'quran') updateLive(); return; }
    if (!typingNow() && !pending) rerender();
  };
}

let toastT;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1800); }

function normalize(s) {
  s = s || {};
  for (const k of ['masjid', 'location', 'calc', 'iqamah', 'jumuah', 'sounds', 'display', 'home', 'qr', 'content', 'language', 'quran']) s[k] ??= {};
  s.qr.items ??= []; s.sounds.custom ??= []; s.content.announcements ??= []; s.calc.adjust ??= {};
  s.content.ayahMode ??= 'rotate'; s.content.showHistory ??= true; s.content.showMasail ??= true;
  for (const k of PRAYERS5) s.iqamah[k] ??= { mode: 'offset', offset: 10, time: '' };
  for (const k of ['adhan', 'pre', 'iqamah', 'khutbah']) s.sounds[k] ??= { on: false };
  return s;
}
let ticking = false;
async function start() {
  try { S = (await api('/api/settings')).settings || {}; } catch (e) { if (e.message !== 'auth') showOffline(start); return; }
  if (!S.masjid) toast(t('aOffline'));
  S = normalize(S);
  try { TV = (await api('/api/state')).state || {}; } catch {}
  $('#login').hidden = true;
  $('#main').hidden = false;
  clearTimeout(retryT);
  page = 'remote';
  history.replaceState({ p: 'remote' }, '', location.pathname);
  render();
  listen();
  if (PAGES[startPage] && startPage !== 'remote') go(startPage);
  startPage = null;
  if (!ticking) {
    ticking = true;
    setInterval(() => { if (page === 'remote' && !document.hidden) { renderCtx(); renderStrip(); } }, 1000);
  }
  loadMeta();
}

// a pairing link opened in a tab that already shows the panel only changes the #hash, so re-run the start-up
window.addEventListener('hashchange', () => { if (/pair=/.test(location.hash)) location.reload(); });
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => ({}));
let startPage = new URLSearchParams(location.search).get('go');
(async function boot() {
  try { S = (await (await fetch('/api/settings', { cache: 'no-store' })).json()).settings; }
  catch { applyLang(); return showOffline(async () => { if (await reachable()) boot(); else showOffline(boot); }); }
  applyLang();
  // opened by scanning the TV's QR code: trade the pairing code for this phone's own key
  const pair = /pair=([\w-]+)/.exec(location.hash);
  if (pair) {
    history.replaceState(null, '', location.pathname);
    const r = await post('/api/pair', { token: pair[1] });
    if (r.ok) { KEY = r.key; store('mos.key', KEY); await start(); toast(t('aConnected')); return; }
    return showLogin(t('aPairFailed'));
  }
  if (KEY && (await post('/api/login', { key: KEY })).ok) return start();
  if (PIN && (await post('/api/login', { pin: PIN })).ok) return start();
  showLogin();
})();
})();
