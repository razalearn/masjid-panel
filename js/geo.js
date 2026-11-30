/* Masjid OS — finding the masjid's exact location. Shared by the TV (js/app.js) and the phone panel (js/admin.js).
   Sources, best first: the device's own location service (GPS / Wi-Fi), a place search (OpenStreetMap),
   pasted coordinates or a map link, and as a last resort the internet address (city-level, approximate). */
'use strict';
const Geo = (() => {
  const round = v => Math.round(+v * 1e5) / 1e5; // 5 decimals ≈ 1 m
  const valid = (lat, lng) => isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(+lat === 0 && +lng === 0);
  const pair = (lat, lng) => (valid(+lat, +lng) ? { lat: round(lat), lng: round(lng) } : null);

  /* Coordinates from typed text or a map link: "17.385, 78.4867", 17°23'06"N 78°29'12"E,
     Google Maps (@lat,lng · !3dlat!4dlng · ?q=lat,lng), OpenStreetMap, Apple Maps and geo: links. */
  function parse(text) {
    let s = String(text || '').trim();
    if (!s) return null;
    try { s = decodeURIComponent(s); } catch {}
    s = s.replace(/\+/g, ' ');
    const N = '(-?\\d{1,3}(?:\\.\\d+)?)';
    const pats = [
      new RegExp(`!3d${N}!4d${N}`),
      new RegExp(`@${N},\\s*${N}`),
      new RegExp(`[?&](?:q|query|ll|sll|center|destination|daddr|saddr|coordinate)=(?:loc:)?\\s*${N}\\s*,\\s*${N}`, 'i'),
      new RegExp(`mlat=${N}.*?mlon=${N}`),
      new RegExp(`#map=\\d+/${N}/${N}`),
      new RegExp(`geo:${N},${N}`, 'i'),
      new RegExp(`^\\(?\\s*${N}\\s*[,;\\s]\\s*${N}\\s*\\)?$`),
    ];
    for (const p of pats) {
      const m = p.exec(s);
      const r = m && pair(m[1], m[2]);
      if (r) return r;
    }
    // degrees, minutes, seconds — 17°23'06.0"N 78°29'12.1"E
    const D = '(\\d{1,3})\\s*[°º]\\s*(?:(\\d{1,2}(?:\\.\\d+)?)\\s*[\'′’]\\s*)?(?:(\\d{1,2}(?:\\.\\d+)?)\\s*["″”]\\s*)?([NSEW])';
    const dms = new RegExp(`${D}[\\s,]+${D}`, 'i').exec(s);
    if (dms) {
      const v = (d, m, x, h) => (+d + (+m || 0) / 60 + (+x || 0) / 3600) * (/[SW]/i.test(h) ? -1 : 1);
      let a = v(dms[1], dms[2], dms[3], dms[4]), b = v(dms[5], dms[6], dms[7], dms[8]);
      if (/[EW]/i.test(dms[4])) [a, b] = [b, a];
      const r = pair(a, b);
      if (r) return r;
    }
    // decimal degrees with hemispheres — 17.385° N, 78.4867° E
    const dd = /(\d{1,3}(?:\.\d+)?)\s*°?\s*([NS])[\s,]+(\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])/i.exec(s);
    if (dd) return pair(+dd[1] * (/S/i.test(dd[2]) ? -1 : 1), +dd[3] * (/W/i.test(dd[4]) ? -1 : 1));
    return null;
  }
  const isUrl = s => /^https?:\/\/\S+$/i.test(String(s || '').trim());

  /* the device's own location service; needs a secure page (https or localhost) */
  const canDevice = () => !!(window.isSecureContext && navigator.geolocation);
  async function device(timeout = 15000) {
    if (!canDevice()) throw new Error('insecure');
    try { // already refused: don't sit waiting for a prompt that will never come
      if ((await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'denied') throw Object.assign(new Error('denied'), { code: 1 });
    } catch (e) { if (e.code === 1) throw e; }
    return new Promise((ok, fail) => {
      navigator.geolocation.getCurrentPosition(
        p => ok({ lat: round(p.coords.latitude), lng: round(p.coords.longitude), accuracy: Math.round(p.coords.accuracy || 0), source: 'device' }),
        fail, { enableHighAccuracy: true, timeout, maximumAge: 0 });
    });
  }

  /* city-level location from the internet address (no permission needed, but only approximate) */
  async function ip() {
    const get = async u => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
    try {
      const j = await get('https://get.geojs.io/v1/ip/geo.json');
      const r = pair(j.latitude, j.longitude);
      if (r) return { ...r, tz: canonTz(j.timezone), place: [j.city, j.region, j.country].filter(Boolean).join(', '), source: 'ip' };
    } catch {}
    const j = await get('https://ipapi.co/json/');
    const r = pair(j.latitude, j.longitude);
    if (!r) throw new Error('no location');
    return { ...r, tz: canonTz(j.timezone), place: [j.city, j.region, j.country_name].filter(Boolean).join(', '), source: 'ip' };
  }

  /* place search and reverse lookup (OpenStreetMap Nominatim — used only when the person asks) */
  const NOM = 'https://nominatim.openstreetmap.org';
  function shortName(a = {}, name) {
    const parts = [name, a.road && !name ? a.road : null, a.neighbourhood || a.suburb || a.quarter, a.city || a.town || a.village || a.county, a.state];
    return [...new Set(parts.filter(Boolean))].slice(0, 3).join(', ');
  }
  async function search(q, lang = 'en') {
    const r = await fetch(`${NOM}/search?format=jsonv2&addressdetails=1&limit=8&accept-language=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.json()).map(x => ({ lat: round(x.lat), lng: round(x.lon), name: x.name || x.display_name.split(',')[0], detail: x.display_name, place: shortName(x.address, x.name) }))
      .filter(x => valid(x.lat, x.lng));
  }
  async function reverse(lat, lng, lang = 'en') {
    try {
      const r = await fetch(`${NOM}/reverse?format=jsonv2&zoom=17&addressdetails=1&accept-language=${encodeURIComponent(lang)}&lat=${lat}&lon=${lng}`);
      if (!r.ok) return '';
      const j = await r.json();
      return shortName(j.address, j.name) || (j.display_name || '').split(',').slice(0, 3).join(',');
    } catch { return ''; }
  }

  /* nearest preset city — used to suggest the usual calculation method for the area */
  function nearest(lat, lng) {
    const rad = x => x * Math.PI / 180;
    let best = null, km = Infinity;
    for (const c of (typeof CITIES !== 'undefined' ? CITIES : [])) {
      const dLat = rad(c[1] - lat), dLng = rad(c[2] - lng);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(c[1])) * Math.sin(dLng / 2) ** 2;
      const d = 12742 * Math.asin(Math.sqrt(a));
      if (d < km) { km = d; best = c; }
    }
    return best ? { city: best, km } : null;
  }
  const mapUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  // browsers still report some old zone names; use the current ones so they match the time-zone list
  const TZ_ALIAS = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Dacca': 'Asia/Dhaka', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Saigon': 'Asia/Ho_Chi_Minh',
    'Asia/Rangoon': 'Asia/Yangon', 'Asia/Ujung_Pandang': 'Asia/Makassar', 'Europe/Kiev': 'Europe/Kyiv', 'Africa/Asmera': 'Africa/Asmara' };
  const canonTz = z => TZ_ALIAS[z] || z;
  const deviceTz = () => { try { return canonTz(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { return ''; } };

  return { parse, isUrl, canDevice, device, ip, search, reverse, nearest, mapUrl, round, valid, deviceTz, canonTz };
})();
