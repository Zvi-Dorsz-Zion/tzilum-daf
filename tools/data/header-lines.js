/* מכין לכל פרק שתי תמונות של שורת הראש, לזיהוי נוסח הכותרת ב-header-ocr.html.
   שימוש: node header-lines.js <תיקיית נתונים>. פלט: hdr.json, hdr.bin */
const fs = require('fs'), path = require('path'), V = require('../../plugin/js/vision.js');
const dir = process.argv[2], read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const shas = read('shas.json'), fd = fs.openSync(path.join(dir, 'strips.bin'), 'r'), by = {};
for (const x of read('strips.json')) (by[x[0]] = by[x[0]] || [])[x[1]] = x;
const VAL = {}; 'אבגדהוזחטיכלמנסעפצק'.split('').forEach((c, i) => { VAL[c] = i < 9 ? i + 1 : i < 18 ? (i - 8) * 10 : 100; });
const pos = (t) => { const s = t.replace('דף ', ''); return s.split('').reduce((a, c) => a + (VAL[c] || 0), 0) * 2 + (s.endsWith(':') ? 1 : 0); };
const out = [], bufs = []; let off = 0;
for (const m in shas) {
  const P = shas[m].perakim, base = pos(shas[m].pages[0]), last = shas[m].pages.length - 1;
  P.forEach(([n, d], k) => {
    const a = pos(d) - base, b = k + 1 < P.length ? pos(P[k + 1][1]) - base : last, o = { m, k, n, from: a + base, to: b + base, im: [] };
    for (const i of [Math.round((a + b) / 2), Math.min(b, Math.max(a + 1, Math.round((a + 2 * b) / 3)))]) {
      const x = by[m] && by[m][i];
      if (!x) continue;
      const d8 = Buffer.alloc(x[2] * x[3]); fs.readSync(fd, d8, 0, d8.length, x[4]);
      const g = { w: x[2], h: x[3], d: new Uint8Array(d8) }, line = V.headerCandidates(g, { ks: [0.8] }).lines[0];
      if (!line) continue;
      const im = V.lineImage(g, line);
      o.im.push([im.w, im.h, off]); bufs.push(Buffer.from(im.d)); off += im.d.length;
    }
    out.push(o);
  });
}
fs.writeFileSync(path.join(dir, 'hdr.json'), JSON.stringify(out));
fs.writeFileSync(path.join(dir, 'hdr.bin'), Buffer.concat(bufs));
console.log(out.length, 'פרקים');
