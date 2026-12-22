/* מהטקסט של ראש הדף אל מסכת ופרק, והכרעה סופית על דף ועמוד. פונקציות טהורות. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Shas = node ? require('./data-shas.js') : root.DafShas;

  const FIN = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  const clean = (s) => String(s || '').replace(/[\u0591-\u05c7]/g, '').replace(/[ךםןףץ]/g, (c) => FIN[c]).replace(/[^א-ת]/g, '');

  const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  function heb(n) {
    let s = '';
    if (n >= 100) { s = 'ק'; n -= 100; }
    if (n === 15 || n === 16) return s + (n === 15 ? 'טו' : 'טז');
    return s + TENS[Math.floor(n / 10)] + ONES[n % 10];
  }
  const VAL = {}; ONES.forEach((c, i) => { if (c) VAL[c] = i; }); TENS.forEach((c, i) => { if (c) VAL[c] = i * 10; });
  Object.assign(VAL, { 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 });
  const unheb = (s) => clean(s).split('').reduce((a, c) => a + (VAL[c] || 0), 0);

  const pos = (daf, amud) => daf * 2 + (amud === 'b' ? 1 : 0);
  const label = (p) => heb(p >> 1) + (p & 1 ? ':' : '.');

  /** מיקום מתוך כותרת של ספר: "דף יב:", "דף יב.", "דף יב ע״ב", "יב, ב", "דף יב עמוד ב". אחרת null. */
  function parseDaf(text) {
    const t = String(text || '').replace(/<[^>]*>/g, '').trim();
    let m = t.match(/^(?:דף\s+)([א-ת]{1,4}(?:["״'׳][א-ת])?)["״'׳]?\s*([.:])/);
    if (m) return pos(unheb(m[1]), m[2] === ':' ? 'b' : 'a');
    m = t.match(/^(?:דף\s+)?([א-ת]{1,4}(?:["״'׳][א-ת])?)["״'׳]?\s*[,\-–]?\s*(?:עמוד\s+|ע["״'׳]{1,2})?([אב])["״'׳]?\s*$/);
    if (m && (/^דף/.test(t) || /[,\-–]|ע["״]|עמוד/.test(t))) return pos(unheb(m[1]), m[2] === 'ב' ? 'b' : 'a');
    m = t.match(/^דף\s+([א-ת]{1,4}(?:["״'׳][א-ת])?)["״'׳]?\s*$/);
    return m ? pos(unheb(m[1]), 'a') : null;
  }

  /** מרחק עריכה בין מה שנקרא לבין הקטע הקרוב ביותר בנוסח המלא (הצילום יכול לחתוך את הקצוות). */
  function subCost(obs, exp) {
    let prev = new Array(exp.length + 1).fill(0);
    for (let i = 1; i <= obs.length; i++) {
      const cur = [i];
      for (let j = 1; j <= exp.length; j++) cur[j] = Math.min(prev[j - 1] + (obs[i - 1] === exp[j - 1] ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
      prev = cur;
    }
    return Math.min.apply(null, prev);
  }

  const FULL = [];
  for (const s of Shas) s.p.forEach((p, i) => FULL.push({ m: s.m, i, name: p[0], ord: p[1], from: p[2], to: p[3], key: clean(p[0] + 'פרק' + p[1] + s.m), min: clean(s.m).length }));

  /** פרקים שמתאימים לטקסט ראש הדף. מחזיר { sim, perakim } עם כל השווים כמעט לטוב ביותר. */
  function matchHeader(text) {
    const obs = clean(text);
    if (obs.length < 3) return { sim: 0, len: obs.length, perakim: [] };
    const r = FULL.map((f) => ({ f, s: 1 - subCost(obs, f.key) / obs.length })).sort((a, b) => b.s - a.s);
    const top = r[0].s, tol = 1.01 / obs.length;
    return { sim: top, len: obs.length, perakim: r.filter((x) => x.s >= top - tol).map((x) => x.f) };
  }

  /** הטקסט אמין מספיק כדי להגביל לפיו: ככל שהוא קצר יותר נדרשת התאמה טובה יותר. */
  const headerGood = (h) => h.perakim.length > 0 && h.len >= 4 && h.sim >= (h.len < 7 ? 0.95 : h.len < 12 ? 0.8 : 0.66);

  const masechtot = (h) => Array.from(new Set(h.perakim.map((p) => p.m)));

  /**
   * מצרף את קריאת המספר עם הפרק. numbers = Vision.readNumber(...).found (הקריאה החופשית),
   * match(found, allowed) מחזיר רשימת {daf,s} בתוך טווח מותר.
   * מחזיר { m, pos, sure, options } — options: מועמדים לאישור, מהסביר לפחות סביר.
   */
  function decide(header, found, match, fallbackMasechet) {
    let per = header && headerGood(header) ? header.perakim : [];
    const read = per.length > 0; // המסכת נקראה מהתמונה, ולא הונחה לפי הספר הפתוח
    if (!per.length && fallbackMasechet) per = FULL.filter((f) => f.m === fallbackMasechet);
    const ms = Array.from(new Set(per.map((p) => p.m)));
    const opts = new Map();
    for (const f of found.slice(0, 10)) {
      const amuds = f.dots && f.dots !== f.side ? [f.side, f.dots] : [f.side];
      for (const amud of amuds) for (const m of ms.length ? ms : [null]) {
        const rng = per.filter((p) => p.m === m);
        // בדף שבו פרק מתחלף, הכותרת יכולה להיות של הפרק הקודם או הבא.
        const ok = (d) => !m || rng.some((p) => pos(d, amud) >= p.from - 1 && pos(d, amud) <= p.to + 1);
        const L = m ? match(f, ok) : f.alts;
        if (!L.length) continue;
        L.slice(0, 4).forEach((x) => {
          const key = m + '|' + pos(x.daf, amud);
          const s = x.s + (f.dots === amud ? 0.05 : 0) - (amud === f.side ? 0 : 0.12) - (f.li || 0) * 0.02;
          const o = opts.get(key);
          if (!o || o.s < s) opts.set(key, { m, pos: pos(x.daf, amud), s, raw: x.s, own: !!f.own, free: f.alts[0].daf === x.daf, dots: f.dots === amud, side: f.side === amud });
        });
      }
    }
    const options = Array.from(opts.values()).sort((a, b) => b.s - a.s);
    const b = options[0];
    if (!b) return { read, m: ms.length === 1 ? ms[0] : null, masechtot: ms, pos: null, sure: false, options: [] };
    const margin = b.s - (options[1] ? options[1].s : 0);
    // פתיחה בלי לשאול רק כשהכול מתיישב: המסכת נקראה, המספר על שורת הראש עצמה, הנקודות מתאימות לצד,
    // והדף הוא הטוב ביותר גם בלי להיעזר בפרק. י' לבדה דומה מדי לכל כתם, ולכן תמיד מאומתת לפי הטקסט.
    const sure = !!(read && b.m && ms.length === 1 && b.own && b.side && b.pos >> 1 !== 10 && b.free && (
      (b.dots && b.raw >= 0.78 && margin >= 0.12) || (b.raw >= 0.9 && margin >= 0.2)));
    return { read, m: b.m, masechtot: ms, pos: b.pos, sure, margin, options: options.slice(0, 8) };
  }

  /* אימות לפי גוף הדף: השוואת מה שנקרא מהדף לטקסט של העמודים המועמדים. */
  function grams(text) {
    const ws = (String(text || '').replace(/<[^>]*>/g, ' ').replace(/[\u0591-\u05c7]/g, '').replace(/[ךםןףץ]/g, (c) => FIN[c]).match(/[א-ת]{2,}/g) || []);
    const s = new Set(), j = ws.join(' ');
    ws.forEach((w, i) => { if (w.length > 2) s.add(w); if (i) s.add(ws[i - 1] + ' ' + w); });
    for (let i = 0; i + 5 <= j.length; i++) s.add('#' + j.slice(i, i + 5));
    return s;
  }
  /** pages: [{pos, text}] → [{pos, s}] מהמתאים ביותר. */
  function matchBody(ocr, pages) {
    const q = grams(ocr), P = pages.map((p) => ({ pos: p.pos, g: grams(p.text) })), df = new Map();
    for (const p of P) for (const g of p.g) if (q.has(g)) df.set(g, (df.get(g) || 0) + 1);
    return P.map((p) => {
      let s = 0;
      for (const g of p.g) if (q.has(g)) s += Math.log((P.length + 1) / df.get(g));
      return { pos: p.pos, s: p.g.size > 40 ? s / Math.pow(p.g.size, 0.25) : 0 };
    }).sort((a, b) => b.s - a.s);
  }

  const api = { Shas, FULL, clean, heb, unheb, pos, label, parseDaf, matchHeader, headerGood, masechtot, decide, matchBody };
  if (node) module.exports = api; else root.Locate = api;
})(typeof window !== 'undefined' ? window : globalThis);
