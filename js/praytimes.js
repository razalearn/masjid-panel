/* Prayer time engine — astronomical calculation, works fully offline.
   Based on the public PrayTimes.org algorithm (v2.3). */
'use strict';

const PrayTimes = (() => {
  const methods = {
    MWL:       { name: 'Muslim World League',                 fajr: 18,   isha: 17 },
    ISNA:      { name: 'ISNA (North America)',                fajr: 15,   isha: 15 },
    Egypt:     { name: 'Egyptian General Authority',          fajr: 19.5, isha: 17.5 },
    Makkah:    { name: 'Umm al-Qura, Makkah',                 fajr: 18.5, isha: '90 min' },
    Karachi:   { name: 'Univ. of Islamic Sciences, Karachi',  fajr: 18,   isha: 18 },
    Dubai:     { name: 'Dubai (UAE)',                          fajr: 18.2, isha: 18.2 },
    Qatar:     { name: 'Qatar',                                fajr: 18,   isha: '90 min' },
    Kuwait:    { name: 'Kuwait',                               fajr: 18,   isha: 17.5 },
    Turkey:    { name: 'Diyanet, Turkey',                      fajr: 18,   isha: 17 },
    Singapore: { name: 'MUIS / JAKIM / Kemenag (SE Asia)',     fajr: 20,   isha: 18 },
    France:    { name: 'UOIF, France',                         fajr: 12,   isha: 12 },
    Tehran:    { name: 'Institute of Geophysics, Tehran',      fajr: 17.7, isha: 14, maghrib: 4.5 },
    Jafari:    { name: 'Shia Ithna-Ashari (Jafari)',           fajr: 16,   isha: 14, maghrib: 4 },
    Custom:    { name: 'Custom angles',                        fajr: 18,   isha: 17 },
  };

  const dtr = d => d * Math.PI / 180;
  const rtd = r => r * 180 / Math.PI;
  const dsin = d => Math.sin(dtr(d));
  const dcos = d => Math.cos(dtr(d));
  const dtan = d => Math.tan(dtr(d));
  const darcsin = x => rtd(Math.asin(x));
  const darccos = x => rtd(Math.acos(x));
  const darctan2 = (y, x) => rtd(Math.atan2(y, x));
  const darccot = x => rtd(Math.atan(1 / x));
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  const fixAngle = a => fix(a, 360);
  const fixHour = a => fix(a, 24);
  const isMin = v => typeof v === 'string' && v.includes('min');
  const num = v => parseFloat(v);
  const timeDiff = (t1, t2) => fixHour(t2 - t1);

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
    const e = 23.439 - 0.00000036 * D;
    const RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15;
    return { declination: darcsin(dsin(e) * dsin(L)), equation: q / 15 - fixHour(RA) };
  }

  /**
   * Returns prayer times as decimal hours in the given UTC offset.
   * opts: { method, asr: 'Standard'|'Hanafi', highLat, elevation, customFajr, customIsha, adjust:{fajr:min,...} }
   */
  function compute(y, m, d, lat, lng, tz, opts = {}) {
    const base = methods[opts.method] || methods.MWL;
    const p = Object.assign({ maghrib: '0 min' }, base);
    if (opts.method === 'Custom') {
      p.fajr = num(opts.customFajr) || 18;
      p.isha = num(opts.customIsha) || 17;
    }
    const asrFactor = opts.asr === 'Hanafi' ? 2 : 1;
    const elv = Math.max(0, num(opts.elevation) || 0);
    const highLat = opts.highLat || 'AngleBased';
    const jDate = julian(y, m, d) - lng / (15 * 24);

    const midDay = t => fixHour(12 - sunPosition(jDate + t).equation);
    const sunAngleTime = (angle, t, ccw) => {
      const decl = sunPosition(jDate + t).declination;
      const noon = midDay(t);
      const v = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
      const tt = darccos(v) / 15;
      return noon + (ccw ? -tt : tt);
    };
    const asrTime = (f, t) => {
      const decl = sunPosition(jDate + t).declination;
      return sunAngleTime(-darccot(f + dtan(Math.abs(lat - decl))), t);
    };
    const riseSet = 0.833 + 0.0347 * Math.sqrt(elv);

    const init = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, maghrib: 18, isha: 18 };
    const dp = {};
    for (const k in init) dp[k] = init[k] / 24;

    const t = {
      fajr: sunAngleTime(num(p.fajr), dp.fajr, true),
      sunrise: sunAngleTime(riseSet, dp.sunrise, true),
      dhuhr: midDay(dp.dhuhr),
      asr: asrTime(asrFactor, dp.asr),
      sunset: sunAngleTime(riseSet, dp.sunset),
      maghrib: isMin(p.maghrib) ? 0 : sunAngleTime(num(p.maghrib), dp.maghrib),
      isha: isMin(p.isha) ? 0 : sunAngleTime(num(p.isha), dp.isha),
    };

    for (const k in t) t[k] += tz - lng / 15;

    if (highLat !== 'None') {
      const night = timeDiff(t.sunset, t.sunrise);
      const portion = angle => {
        if (highLat === 'NightMiddle') return night / 2;
        if (highLat === 'OneSeventh') return night / 7;
        return (angle / 60) * night; // AngleBased
      };
      const adj = (time, baseT, angle, ccw) => {
        const por = portion(angle);
        const diff = ccw ? timeDiff(time, baseT) : timeDiff(baseT, time);
        return (isNaN(time) || diff > por) ? baseT + (ccw ? -por : por) : time;
      };
      t.fajr = adj(t.fajr, t.sunrise, num(p.fajr), true);
      if (!isMin(p.isha)) t.isha = adj(t.isha, t.sunset, num(p.isha), false);
      if (!isMin(p.maghrib)) t.maghrib = adj(t.maghrib, t.sunset, num(p.maghrib), false);
    }

    if (isMin(p.maghrib)) t.maghrib = t.sunset + num(p.maghrib) / 60;
    if (isMin(p.isha)) t.isha = t.maghrib + num(p.isha) / 60;

    const tune = opts.adjust || {};
    for (const k in t) t[k] += (num(tune[k]) || 0) / 60;
    // round to the nearest minute
    for (const k in t) t[k] = Math.round(fixHour(t[k]) * 60) / 60;
    return t;
  }

  return { methods, compute };
})();

if (typeof module !== 'undefined') module.exports = PrayTimes;
