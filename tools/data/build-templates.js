/* בונה את plugin/js/data-numbers.js: תמונת ממוצע לכל מספר דף, מתוך ראשי הדפים של קובצי ה-PDF.
   שימוש: node build-templates.js <תיקיית נתונים> <קובץ פלט> [even|all] [חלק] [מספר חלקים]
   התיקייה מכילה strips.json (‏[מסכת, אינדקס, רוחב, גובה, היסט]) ו-strips.bin. */
const fs = require('fs'), path = require('path'), V = require('../../plugin/js/vision.js');
const [dir, out, mode] = process.argv.slice(2);
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'strips.json'), 'utf8')), fd = fs.openSync(path.join(dir, 'strips.bin'), 'r');
const names = [...new Set(meta.map((m) => m[0]))], acc = {}, stat = { ok: 0, noline: 0, nocluster: 0, amudOk: 0, amudBad: 0, amudNone: 0 }, miss = [];
const t0 = Date.now();
for (const [m, i, w, h, off] of meta) {
  if (mode === 'even' && names.indexOf(m) % 2) continue;
  const idx = (m === 'תמיד' ? 51 : 4) + i, daf = idx >> 1, amud = idx & 1 ? 'b' : 'a';
  // די ב-14 דוגמאות לכל דף; הדפים הנמוכים מופיעים בכל המסכתות.
  if ((acc[daf] || []).length >= 14) continue;
  const d = Buffer.alloc(w * h); fs.readSync(fd, d, 0, d.length, off);
  const g = { w, h, d: new Uint8Array(d) };
  const c = V.headerCandidates(g, { ks: [0.8] }), line = c.lines[0];
  if (!line) { stat.noline++; continue; }
  const cl = V.numberClusters(line).filter((x) => x.side === (amud === 'a' ? 'left' : 'right') && (daf === 10 ? x.tall < line.h * 0.7 : x.tall > line.h * 0.8)).sort((a, b) => a.gap - b.gap)[0];
  if (!cl) { stat.nocluster++; if (miss.length < 12) miss.push(m + ' ' + daf + amud); continue; }
  const n = V.numberImage(g, cl, line.h)[0];
  if (!n) continue;
  stat[n.amud === amud ? 'amudOk' : n.amud ? 'amudBad' : 'amudNone']++;
  (acc[daf] = acc[daf] || []).push(V.normalizeNumber(n)); stat.ok++;
}
const T = {};
let dropped = 0;
for (const daf in acc) {
  let L = acc[daf]; const mw = V.median(L.map((x) => x.w));
  L = L.filter((x) => Math.abs(Math.log(x.w / mw)) < 0.16);
  const avg = (A) => { const s = new Float32Array(mw * V.TH); for (const x of A) V.blur(V.stretch(x.d, x.w, V.TH, mw), mw, V.TH).forEach((v, k) => { s[k] += v / A.length; }); return s; };
  dropped += acc[daf].length - L.length;
  T[daf] = { w: mw, n: L.length, d: Buffer.from(avg(L).map((v) => Math.round(Math.min(1, v) * 255))).toString('base64') };
}
console.log(JSON.stringify(stat), 'דפים:', Object.keys(T).length, 'חריגים שסוננו:', dropped, 'חסרים:', Array.from({ length: 175 }, (_, k) => k + 2).filter((k) => !T[k]).join(','), miss.join(' | '), (Date.now() - t0) + 'ms');
fs.writeFileSync(out, '/* נוצר על ידי tools/data/build-templates.js — אין לערוך ידנית. */\n(function(r){var T=' + JSON.stringify(T) + ';if(typeof module!=="undefined"&&module.exports)module.exports=T;else r.DafNumbers=T;})(typeof window!=="undefined"?window:globalThis);\n');
