/* Masjid OS phone panel — talking to a TV app through the internet relay.
   Loaded before js/admin.js in the online copy of the phone panel (made by tv/make_kit.py). The panel's
   /api requests and its live updates are carried to the TV over the encrypted relay; the room and key come from
   the TV's QR code (…#pair=<token>) and are kept on this phone. */
'use strict';
(() => {
const R = window.MOSRelay;
const K_CREDS = 'masjidos.relay.creds', K_DEVICE = 'masjidos.relay.device';
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
if (!R || !R.supported()) return;

let device = ls.get(K_DEVICE);
if (!device) { device = R.rand(9); ls.set(K_DEVICE, device); }
let creds = ls.get(K_CREDS);
const fromQr = R.parseToken((/pair=([\w-]+)/.exec(location.hash) || [])[1]);
if (fromQr) { creds = fromQr; ls.set(K_CREDS, creds); }

const pending = new Map();
const listeners = new Set();
let chan = null;
function connect() {
  if (chan) chan.stop();
  if (!creds) return;
  chan = new R.Channel({
    creds, side: 'phone',
    onMessage(m) {
      if (m.re) { const f = pending.get(m.re); if (f) { pending.delete(m.re); f(m); } }
      else if (m.ev) listeners.forEach(es => es.message(m.ev));
    },
    onStatus(up) { listeners.forEach(es => (up ? es.open() : es.error())); },
  });
  chan.start();
}
connect();

async function rpc(method, path, body, client) {
  if (!chan || !(await chan.ready(6000))) throw new TypeError('Failed to fetch');
  const id = R.rand(9);
  const answer = new Promise((resolve, reject) => {
    const t = setTimeout(() => { pending.delete(id); reject(new TypeError('Failed to fetch')); }, 8000);
    pending.set(id, m => { clearTimeout(t); resolve(m); });
  });
  await chan.send({ rq: { id, m: method, p: path, b: body, c: client, d: device } });
  const m = await answer;
  return R.jsonResponse(m.j, m.st || 200);
}

/* uploaded QR images travel inside the settings, so they are made small first */
function shrinkImage(file, max = 480) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = k < 1 ? true : false;
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const png = c.toDataURL('image/png');
      resolve(png.length < 120000 ? png : c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  if (!R.isApi(input)) return realFetch(input, init);
  const rq = R.requestOf(input, init);
  const p = rq.path.split('?')[0];
  let body = null;
  try { body = typeof rq.body === 'string' ? JSON.parse(rq.body) : null; } catch {}
  if (p === '/api/pair' && rq.method === 'POST') {
    const c = R.parseToken(body && body.token);
    if (!c) return R.jsonResponse({ ok: false }, 403);
    creds = c; ls.set(K_CREDS, c); connect();
    return R.jsonResponse({ ok: true, key: 'relay' });
  }
  if (p === '/api/login' && rq.method === 'POST') return R.jsonResponse({ ok: !!creds }, creds ? 200 : 403);
  if (p === '/api/upload') {
    const kind = new URLSearchParams(rq.path.split('?')[1] || '').get('kind');
    const name = new URLSearchParams(rq.path.split('?')[1] || '').get('name') || 'file';
    if (kind === 'image' && rq.body instanceof Blob) {
      try { return R.jsonResponse({ ok: true, url: await shrinkImage(rq.body), name: name.replace(/\.[^.]+$/, '') }); }
      catch { return R.jsonResponse({ ok: false, error: 'type' }); }
    }
    return R.jsonResponse({ ok: false, error: 'relay' });
  }
  if (!creds) throw new TypeError('Failed to fetch');   // never paired: the panel shows "can't reach the screen"
  return rpc(rq.method, rq.path, body, rq.client);
};
const RealES = window.EventSource;
window.EventSource = function (url, opts) {
  if (!R.isApi(String(url))) return new RealES(url, opts);
  return new R.FakeEventSource(es => {
    listeners.add(es);
    if (chan && chan.up) setTimeout(() => es.open(), 0);
    return () => listeners.delete(es);
  }, false);
};
window.MOS_RELAY = { forget() { ls.set(K_CREDS, null); creds = null; if (chan) chan.stop(); chan = null; } };
})();
