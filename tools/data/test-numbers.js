/* בדיקת קריאת הדף והעמוד על ראשי דפים מעוותים, ממסכתות שלא שימשו לבניית הדוגמאות.
   שימוש: node test-numbers.js <תיקיית נתונים> <קובץ דוגמאות> <מספר בדיקות> <זרע> <רמת קושי 1-3> */
const fs = require('fs'), path = require('path'), V = require('../../plugin/js/vision.js');
const [dir, tpl, N, seed, lvl] = process.argv.slice(2), L = +lvl;
const Loc = require('../../plugin/js/locate.js');
const raw = require(path.resolve(tpl)), T = {};
for (const k in raw) T[k] = { w: raw[k].w, d: Float32Array.from(Buffer.from(raw[k].d, 'base64'), (v) => v / 255) };
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'strips.json'), 'utf8')), fd = fs.openSync(path.join(dir, 'strips.bin'), 'r');
const names = [...new Set(meta.map((m) => m[0]))];
let s = +seed * 7919 + 13; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, U = (a, b) => a + (b - a) * rnd();
const pool = meta.filter((m) => names.indexOf(m[0]) % 2 && m[0] !== 'תמיד' && m[0] !== 'נזיר' && 4 + m[1] < 246);
const st = { n: 0, noHeader: 0, noNumber: 0, top1: 0, bothOk: 0, confident: 0, confWrong: 0 }, bad = [];
function distort(g) {
  const sc = U(0.75, 1.25), a = U(-0.07, 0.07) * L, sh = U(-0.12, 0.12) * L, sig = U(0.5, 1.1) * L, W = Math.round(g.w * sc * 0.96), H = Math.round(g.h * sc * 1.5);
  const o = new Float32Array(W * H), bend = U(-14, 14) * L * sc;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x - W / 2, v = y - H / 2 - bend * Math.pow(2 * u / W, 2);
    const X = Math.round((u + sh * v + a * v) / sc + g.w / 2), Y = Math.round((v - a * u) / sc + g.h / 2);
    o[y * W + x] = X >= 0 && Y >= 0 && X < g.w && Y < g.h ? g.d[Y * g.w + X] : 255;
  }
  const r = Math.max(1, Math.round(sig)), d = new Uint8Array(W * H), lo = U(50, 95), hi = U(150, 215), tilt = U(-30, 30);
  let t = o; for (let p = 0; p < 2; p++) { t = box(t, W, H, r, 1, 0); t = box(t, W, H, r, 0, 1); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = Math.max(0, Math.min(255, lo + (hi - lo) * t[y * W + x] / 255 + tilt * x / W + U(-5, 5) * L));
  return { w: W, h: H, d };
}
function box(a, W, H, r, dx, dy) { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let q = 0, n = 0; for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >= 0 && Y >= 0 && X < W && Y < H) { q += a[Y * W + X]; n++; } } o[y * W + x] = q / n; } return o; }
const t0 = Date.now();
for (let q = 0; q < +N && Date.now() - t0 < 55000; q++) {
  const [m, i, w, h, off] = pool[Math.floor(rnd() * pool.length)], idx = 4 + i, daf = idx >> 1, amud = idx & 1 ? 'b' : 'a';
  const b = Buffer.alloc(w * h); fs.readSync(fd, b, 0, b.length, off);
  const clean = { w, h, d: new Uint8Array(b) };
  if (process.env.ERASE) { // מוחקים את המספר: אסור שתהיה כאן פתיחה בטוחה
    const hc = V.headerCandidates(clean, { ks: [0.8] }).lines[0], cl = hc && V.numberClusters(hc).filter((x) => x.side === (amud === 'a' ? 'left' : 'right') && x.tall > hc.h * 0.45).sort((p, r) => p.gap - r.gap)[0];
    if (!cl) continue;
    for (let y = Math.max(0, cl.y0 - 3); y < Math.min(h, cl.y1 + 4); y++) for (let x = cl.x0 - 3; x < cl.x1 + 4; x++) clean.d[y * w + x] = 255;
  }
  const g = distort(clean);
  st.n++;
  const r = V.readNumber(g, T);
  if (!r.lines) { st.noHeader++; continue; }
  // כמו בתוסף: הפרק נקרא מהכותרת, והמספר נבחר מתוך טווח הפרק.
  const per = Loc.FULL.filter((f) => f.m === m && idx >= f.from && idx <= f.to).slice(-1);
  const dec = Loc.decide({ sim: 1, len: 20, perakim: per }, r.found.map((f) => Object.assign({}, f, { own: f.li === 0 })), (f, ok) => V.matchNumber(f.n, T, ok, f.rel));
  const okP = dec.pos === idx; st.perek = (st.perek || 0) + okP; st.sure = (st.sure || 0) + dec.sure;
  if (process.env.ERASE && dec.sure) bad.push(`${m}${Loc.label(idx)}→${Loc.label(dec.pos)} raw ${dec.options[0].raw.toFixed(2)} m ${dec.margin.toFixed(2)} free ${dec.options[0].free}`);
  if (dec.sure && !okP) { st.sureWrong = (st.sureWrong || 0) + 1; bad.push('!!' + m + Loc.label(idx) + '→' + Loc.label(dec.pos)); }
  if (dec.options.slice(0, 4).some((o) => o.pos === idx)) st.inTop4 = (st.inTop4 || 0) + 1;
  if (!r.best) { st.noNumber++; bad.push(m + ' ' + daf + amud + ' ללא'); continue; }
  const ok = r.best.daf === daf && r.best.amud === amud;
  if (r.best.daf === daf) st.top1++;
  if (ok) st.bothOk++;
  if (r.best.sure) { st.confident++; if (!ok) { st.confWrong++; } }
  if (!ok && process.env.DBG && L === 1) { r.found.slice(0, 4).forEach((x) => console.log(m, daf + amud, 'h', x.line.h, 'li', x.li, x.side, x.dots, x.daf, x.s.toFixed(2), 'rel', x.rel.toFixed(2), 'box', JSON.stringify(x.n.box), x.n.w, x.n.h)); fs.writeFileSync(path.join(dir, 'dbg_' + st.n + '.pgm'), Buffer.concat([Buffer.from(`P5\n${g.w} ${g.h}\n255\n`), Buffer.from(g.d)])); }
  if (!ok) bad.push(`${m} ${daf}${amud}→${r.best.daf}${r.best.amud} ${r.best.s.toFixed(2)}/${r.best.margin.toFixed(2)}${r.best.sure ? ' בטוח!' : ''}`);
}
console.log('רמה', L, JSON.stringify(st), Math.round((Date.now() - t0) / st.n) + 'ms לתמונה', (process.env.ERASE ? bad.filter((x) => /raw/.test(x)) : bad).slice(0, 14).join(' | '));
