/* Masjid OS relay: phone ⇄ TV through a public MQTT broker (MQTT 3.1.1 over secure WebSocket).
   Used when there is no Masjid OS server on the network (the TV app on its own). Every message is encrypted
   with AES-GCM using a key that only the TV's QR code carries, so the broker only ever sees noise; messages
   also carry a time and an id, so an old one can't be replayed.
   Topics:  mos1/<room>/t  TV → phones   ·   mos1/<room>/p  phones → TV */
'use strict';
window.MOSRelay = (() => {
// Public brokers, tried in this order (both sides use the same list). A masjid can use its own broker instead
// by setting window.MOS_RELAY_BROKERS before this file loads.
const BROKERS = (Array.isArray(window.MOS_RELAY_BROKERS) && window.MOS_RELAY_BROKERS.length) ? window.MOS_RELAY_BROKERS : [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
  'wss://mqtt.eclipseprojects.io:443/mqtt',
];
const enc = new TextEncoder(), dec = new TextDecoder();
const supported = () => !!(window.crypto && crypto.subtle && window.WebSocket);

/* ───────── bytes ───────── */
function b64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
const randBytes = n => crypto.getRandomValues(new Uint8Array(n));
const rand = (n = 9) => b64u(randBytes(n));
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ───────── pairing token (what the QR code carries) ─────────
   "m" + broker index (1 digit) + room (16 bytes) + key (32 bytes), base64url; only [A-Za-z0-9_-]. */
function newCreds() { return { b: 0, room: rand(16), key: rand(32) }; }
const token = c => `m${c.b}${c.room}${c.key}`;
function parseToken(t) {
  const m = /^m(\d)([\w-]{22})([\w-]{43})$/.exec(t || '');
  return m ? { b: +m[1], room: m[2], key: m[3] } : null;
}

/* ───────── MQTT 3.1.1 (only what is needed: QoS 0) ───────── */
const utf = s => { const b = enc.encode(s); return concat(Uint8Array.of(b.length >> 8, b.length & 255), b); };
function packet(type, body) {
  const len = [];
  let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
  return concat(Uint8Array.of(type, ...len), body);
}
class Mqtt {
  constructor(url, onPublish, onClose) {
    this.url = url; this.onPublish = onPublish; this.onClose = onClose;
    this.buf = new Uint8Array(0); this.ws = null; this.pid = 1; this.ping = null; this.closed = false;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = err => { if (!settled) { settled = true; reject(err); } this.close(); };
      const timer = setTimeout(() => fail(new Error('timeout')), 8000);
      let ws;
      try { ws = this.ws = new WebSocket(this.url, ['mqtt']); } catch (e) { clearTimeout(timer); return fail(e); }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        const id = 'mos' + rand(12).replace(/[-_]/g, 'x').slice(0, 16);
        ws.send(packet(0x10, concat(utf('MQTT'), Uint8Array.of(4, 0x02, 0, 30), utf(id))));
      };
      ws.onmessage = e => {
        this.buf = concat(this.buf, new Uint8Array(e.data));
        for (;;) {
          const p = this.next();
          if (!p) break;
          const type = p.head >> 4;
          if (type === 2) {                       // CONNACK
            clearTimeout(timer);
            if (p.body[1] !== 0) return fail(new Error('refused ' + p.body[1]));
            settled = true;
            this.ping = setInterval(() => this.send(Uint8Array.of(0xC0, 0)), 20000);
            resolve(this);
          } else if (type === 3) {                // PUBLISH
            const tl = (p.body[0] << 8) | p.body[1];
            const topic = dec.decode(p.body.subarray(2, 2 + tl));
            const qos = (p.head >> 1) & 3;
            const payload = p.body.subarray(2 + tl + (qos ? 2 : 0));
            try { this.onPublish(topic, payload); } catch {}
          }
        }
      };
      ws.onerror = () => fail(new Error('socket'));
      ws.onclose = () => {
        clearTimeout(timer);
        if (!settled) { settled = true; reject(new Error('closed')); }
        this.cleanup();
      };
    });
  }
  next() {                                       // one whole packet from the buffer, if there is one
    const b = this.buf;
    if (b.length < 2) return null;
    let len = 0, mul = 1, i = 1, d;
    do { if (i >= b.length) return null; d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128 && i < 5);
    if (b.length < i + len) return null;
    const p = { head: b[0], body: b.subarray(i, i + len) };
    this.buf = b.slice(i + len);
    return p;
  }
  send(bytes) { try { if (this.ws && this.ws.readyState === 1) { this.ws.send(bytes); return true; } } catch {} return false; }
  subscribe(topic) {
    const id = this.pid++ & 0xFFFF || 1;
    return this.send(packet(0x82, concat(Uint8Array.of(id >> 8, id & 255), utf(topic), Uint8Array.of(0))));
  }
  publish(topic, payload) { return this.send(packet(0x30, concat(utf(topic), payload))); }
  cleanup() {
    clearInterval(this.ping); this.ping = null;
    if (!this.closed) { this.closed = true; try { this.onClose(); } catch {} }
  }
  close() { try { this.ws && this.ws.close(); } catch {} this.cleanup(); }
}

/* ───────── encrypted channel with automatic reconnect ───────── */
class Channel {
  /* opts: creds {b, room, key}, side 'tv' | 'phone', onMessage(obj), onStatus(up) */
  constructor(opts) {
    Object.assign(this, opts);
    this.up = false; this.stopped = false; this.mq = null; this.seen = new Map(); this.waiters = [];
    this.broker = Math.min(this.creds.b || 0, BROKERS.length - 1);
    this.sendTopic = `mos1/${this.creds.room}/${this.side === 'tv' ? 't' : 'p'}`;
    this.recvTopic = `mos1/${this.creds.room}/${this.side === 'tv' ? 'p' : 't'}`;
  }
  async start() {
    this.cryptoKey = await crypto.subtle.importKey('raw', unb64u(this.creds.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
    let fails = 0;
    while (!this.stopped) {
      const url = BROKERS[this.broker];
      const closed = new Promise(res => {
        this.mq = new Mqtt(url, (topic, payload) => this.receive(topic, payload), res);
      });
      try {
        await this.mq.connect();
        this.mq.subscribe(this.recvTopic);
        fails = 0;
        this.setUp(true);
        await closed;
        this.setUp(false);
      } catch {
        this.setUp(false);
        fails++;
        this.broker = (this.broker + 1) % BROKERS.length;   // try the next broker
      }
      if (!this.stopped) await new Promise(r => setTimeout(r, Math.min(30000, 1000 * 2 ** Math.min(fails, 5))));
    }
  }
  stop() { this.stopped = true; if (this.mq) this.mq.close(); this.setUp(false); }
  setUp(v) {
    if (this.up === v) return;
    this.up = v;
    if (v) { this.waiters.splice(0).forEach(f => f()); }
    try { this.onStatus && this.onStatus(v); } catch {}
  }
  ready(ms = 6000) {
    if (this.up) return Promise.resolve(true);
    return new Promise(res => { const t = setTimeout(() => res(false), ms); this.waiters.push(() => { clearTimeout(t); res(true); }); });
  }
  async send(obj) {
    if (!this.up || !this.cryptoKey) return false;
    const iv = randBytes(12);
    const data = enc.encode(JSON.stringify(Object.assign({ ts: Date.now(), n: rand(9) }, obj)));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.cryptoKey, data));
    return this.mq.publish(this.sendTopic, concat(iv, ct));
  }
  async receive(topic, payload) {
    if (topic !== this.recvTopic || payload.length < 29) return;
    let obj;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.subarray(0, 12) }, this.cryptoKey, payload.subarray(12));
      obj = JSON.parse(dec.decode(plain));
    } catch { return; }                                    // not ours / tampered
    const now = Date.now();
    if (!obj || Math.abs(now - obj.ts) > 5 * 60 * 1000 || this.seen.has(obj.n)) return;
    this.seen.set(obj.n, now);
    if (this.seen.size > 1000) for (const [k, t] of this.seen) { if (now - t > 5 * 60 * 1000 || this.seen.size > 800) this.seen.delete(k); else break; }
    this.onMessage(obj);
  }
}

/* ───────── a stand-in for EventSource('/api/events') ───────── */
class FakeEventSource {
  constructor(subscribe, startOpen = true) {
    this.readyState = 0; this.onopen = this.onmessage = this.onerror = null; this.listeners = {};
    this.unsub = subscribe(this);
    if (startOpen) setTimeout(() => this.open(), 0);
  }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); }
  emit(t, e) { if (this.readyState === 2) return; try { this['on' + t] && this['on' + t](e); } catch {} (this.listeners[t] || []).forEach(f => { try { f(e); } catch {} }); }
  open() { if (this.readyState === 2) return; this.readyState = 1; this.emit('open', new Event('open')); }
  error() { if (this.readyState === 2) return; this.emit('error', new Event('error')); }
  message(msg) { this.emit('message', new MessageEvent('message', { data: JSON.stringify(msg) })); }
  close() { this.readyState = 2; this.unsub && this.unsub(); }
}

const jsonResponse = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
function requestOf(input, init) {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  let path = url;
  try { const u = new URL(url, location.href); if (u.pathname.includes('/api/')) path = u.pathname.slice(u.pathname.indexOf('/api/')) + u.search; } catch {}
  const headers = (init && init.headers) || {};
  const get = k => (headers instanceof Headers ? headers.get(k) : headers[k] || headers[k.toLowerCase()]) || '';
  return { url, path, method: ((init && init.method) || 'GET').toUpperCase(), body: init && init.body, client: get('X-Client') };
}
const isApi = (input) => {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  return /^\/api\//.test(url) || /^api\//.test(url);
};

return { BROKERS, supported, rand, newCreds, token, parseToken, Channel, FakeEventSource, jsonResponse, requestOf, isApi };
})();
