/* עיבוד התמונה: איתור שורת ראש הדף, יישורה, ובידוד מספר הדף והנקודות.
   פונקציות טהורות בלבד (בלי DOM), כדי שאפשר יהיה לבדוק אותן גם ב-Node.
   תמונה אפורה = { w, h, d } כש-d הוא Uint8Array (0 שחור, 255 לבן). */
(function (root) {
  'use strict';

  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

  /** סף מקומי: פיקסל כהה ביחס לסביבתו. מחזיר 1 לדיו ו-0 לרקע. */
  function binarize(g, k, radius) {
    const { w, h, d } = g, W = w + 1;
    const I = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) {
      let r = 0;
      for (let x = 0; x < w; x++) { r += d[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + r; }
    }
    const R = radius || Math.max(12, Math.round(w * 0.022)), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R);
        const m = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        const v = d[y * w + x];
        out[y * w + x] = v < m * k && m - v > 14 ? 1 : 0;
      }
    }
    return out;
  }

  /** רכיבים קשירים (8 שכנים): [{x0,y0,x1,y1,w,h,cx,cy,area}] */
  function components(bin, w, h) {
    const lab = new Int32Array(w * h), par = [0];
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!bin[p]) continue;
      let l = 0;
      for (let k = 0; k < 4; k++) {
        const n = k === 0 ? (x ? lab[p - 1] : 0) : !y ? 0 : k === 1 ? lab[p - w] : k === 2 ? (x ? lab[p - w - 1] : 0) : x < w - 1 ? lab[p - w + 1] : 0;
        if (!n) continue;
        const r = find(n);
        if (!l) l = r; else if (r !== l) { const a = Math.min(l, r), b = Math.max(l, r); par[b] = a; l = a; }
      }
      if (!l) { l = par.length; par.push(l); }
      lab[p] = l;
    }
    const m = new Map();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const l = lab[y * w + x];
      if (!l) continue;
      const r = find(l);
      let c = m.get(r);
      if (!c) m.set(r, c = { x0: x, y0: y, x1: x, y1: y, area: 0 });
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y > c.y1) c.y1 = y;
      c.area++;
    }
    const out = [];
    for (const c of m.values()) {
      c.w = c.x1 - c.x0 + 1; c.h = c.y1 - c.y0 + 1; c.cx = (c.x0 + c.x1) / 2; c.cy = (c.y0 + c.y1) / 2;
      out.push(c);
    }
    return out;
  }

  /** קיבוץ אותיות לשורות: כל אות מתחברת לשכנות קרובות בגובה דומה. */
  function textLines(comps, W, H) {
    const L = comps.filter((c) => c.h >= 11 && c.h < H * 0.2 && c.w < c.h * 3 && c.w > c.h * 0.12 && c.area > c.w * c.h * 0.12)
      .sort((a, b) => a.x0 - b.x0);
    const par = L.map((_, i) => i);
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j], m = Math.max(a.h, b.h);
        if (b.x0 - a.x1 > a.h * 2.2 && b.x0 - a.x1 > 160) break;
        const gap = b.x0 - a.x1;
        if (gap > m * 1.5 || gap < -m * 0.6) continue;
        const r = a.h / b.h;
        if (r > 1.75 || r < 0.57) continue;
        const dist = Math.max(1, b.cx - a.cx);
        if (Math.abs(b.cy - a.cy) > m * 0.32 + dist * 0.12) continue;
        par[find(j)] = find(i);
      }
    }
    const g = new Map();
    L.forEach((c, i) => { const r = find(i); if (!g.has(r)) g.set(r, []); g.get(r).push(c); });
    const lines = [];
    for (const cs of g.values()) {
      if (cs.length < 3) continue;
      cs.sort((a, b) => a.x0 - b.x0);
      const h = median(cs.map((c) => c.h));
      const x0 = cs[0].x0, x1 = Math.max.apply(null, cs.map((c) => c.x1));
      if (x1 - x0 < h * 2) continue;
      lines.push({ comps: cs, h, x0, x1, fit: fitLine(cs) });
    }
    return joinLines(lines);
  }

  /** בראש הדף יש רווח גדול בין שם הפרק, מספרו והמסכת: מאחדים חלקים באותו גובה ובאותו קו. */
  function joinLines(lines) {
    lines.sort((a, b) => a.x0 - b.x0);
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j], H = Math.min(a.h, b.h), gap = b.x0 - a.x1;
      if (gap < 0 || gap > H * 3.1 || Math.max(a.h, b.h) > H * 1.3 || a.comps.length < 4 || b.comps.length < 3) continue;
      const pa = a.comps.slice(-3), pb = b.comps.slice(0, 3);
      if (Math.abs(median(pa.map((c) => c.cy)) - median(pb.map((c) => c.cy))) > H * 0.4) continue;
      const comps = a.comps.concat(b.comps).sort((p, q) => p.x0 - q.x0);
      lines[i] = { comps, h: median(comps.map((c) => c.h)), x0: a.x0, x1: Math.max(a.x1, b.x1), fit: fitLine(comps) };
      lines.splice(j, 1); j = i;
    }
    return lines;
  }

  /** התאמת ישר יציבה (Theil–Sen) למרכזי האותיות. */
  function fitLine(cs) {
    const s = [];
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const dx = cs[j].cx - cs[i].cx;
      if (dx > cs[i].h) s.push((cs[j].cy - cs[i].cy) / dx);
    }
    const a = s.length ? median(s) : 0;
    return { a, b: median(cs.map((c) => c.cy - a * c.cx)) };
  }

  /** דגימה מסובבת מהתמונה המקורית: מלבן שמרכזו (cx,cy), בזווית השורה. */
  function sampleRotated(g, cx, cy, slope, width, height, scale) {
    const n = Math.hypot(1, slope), ux = 1 / n, uy = slope / n;
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    const d = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / scale - width / 2, v = (y + 0.5) / scale - height / 2;
      const X = cx + u * ux - v * uy - 0.5, Y = cy + u * uy + v * ux - 0.5;
      const xi = Math.floor(X), yi = Math.floor(Y);
      if (xi < 0 || yi < 0 || xi >= g.w - 1 || yi >= g.h - 1) { d[y * w + x] = 255; continue; }
      const fx = X - xi, fy = Y - yi, p = yi * g.w + xi;
      d[y * w + x] = (g.d[p] * (1 - fx) + g.d[p + 1] * fx) * (1 - fy) + (g.d[p + g.w] * (1 - fx) + g.d[p + g.w + 1] * fx) * fy;
    }
    return { w, h, d };
  }

  /** שורות שיכולות להיות ראש הדף, מהסבירה לפחות סבירה. כמה ספים, כי צילום מטושטש מפרק אותיות. */
  function headerCandidates(g, opts) {
    const all = [], sets = [];
    for (const k of (opts && opts.ks) || [0.8, 0.9]) {
      const bin = binarize(g, k, Math.round(g.w * (k > 0.85 ? 0.035 : 0.022)));
      const comps = components(bin, g.w, g.h).filter((c) => c.area >= 6);
      const lines = textLines(comps, g.w, g.h);
      sets.push(comps);
      for (const l of lines) {
        l.sets = sets;
        l.mid = l.fit.a * (l.x0 + l.x1) / 2 + l.fit.b;
        // אותיות גדולות, שורה ארוכה, ובלי שורה גדולה לא פחות מעליה.
        const above = lines.filter((o) => o !== l && o.comps.length >= 5 && o.h > l.h * 0.6 &&
          o.fit.a * (o.x0 + o.x1) / 2 + o.fit.b < l.mid - l.h * 1.2).length;
        l.score = l.h * Math.sqrt(Math.min(l.comps.length, 22)) * (Math.abs(l.fit.a) > 0.45 ? 0.3 : 1) / (1 + 0.35 * Math.min(above, 8));
        all.push(l);
      }
    }
    all.sort((a, b) => b.score - a.score);
    return { lines: all.slice(0, 9), all };
  }

  /** שורת הראש המיושרת, מוכנה לזיהוי טקסט (גובה אות כ-38 פיקסלים). */
  function lineImage(g, line) {
    const cx = (line.x0 + line.x1) / 2, cy = line.fit.a * cx + line.fit.b;
    const ends = [line.comps[0], line.comps[line.comps.length - 1]];
    // עיקול של הספר: מרחיבים את הגובה כשקצות השורה סוטים מהישר.
    const bend = Math.max.apply(null, ends.concat(line.comps).map((c) => Math.abs(c.cy - (line.fit.a * c.cx + line.fit.b))));
    const height = line.h * 2.1 + bend * 1.6;
    return sampleRotated(g, cx, cy, line.fit.a, (line.x1 - line.x0) * Math.hypot(1, line.fit.a) + line.h * 1.6, height, 38 / line.h);
  }

  /** מספר הדף: קבוצת אותיות קטנה באותו גובה, מופרדת מימין או משמאל לשורה. */
  function numberClusters(line) {
    const out = [], seen = new Set();
    for (const comps of line.sets) for (const gr of clustersIn(line, comps)) {
      const key = gr.side + Math.round(gr.x0 / 6) + '_' + Math.round(gr.x1 / 6);
      if (!seen.has(key)) { seen.add(key); out.push(gr); }
    }
    return out;
  }
  function clustersIn(line, comps) {
    const H = line.h, out = [];
    for (const side of ['left', 'right']) {
      const cs = line.comps, end = side === 'left' ? cs.slice(0, 7) : cs.slice(-7);
      const loc = end.length >= 4 ? fitLine(end) : line.fit;
      const edge = side === 'left' ? line.x0 : line.x1;
      const slope = (loc.a + line.fit.a) / 2;
      const y0 = median(end.map((c) => c.cy - slope * c.cx));
      const near = comps.filter((c) => {
        const gap = side === 'left' ? edge - c.x1 : c.x0 - edge;
        if (gap < H * 0.25 || gap > H * 25 || c.h > H * 1.9 || c.w > H * 2.2) return false;
        const tol = H * 0.75 + gap * 0.055;
        return Math.abs(c.cy - (slope * c.cx + y0)) < tol && c.area >= Math.max(4, H * H * 0.006);
      }).sort((a, b) => side === 'left' ? b.cx - a.cx : a.cx - b.cx);
      // קיבוץ לפי קרבה לרוחב ולגובה, כדי ששורה סמוכה לא תידבק למספר.
      const groups = [];
      for (const c of near) {
        const hit = groups.filter((q) => Math.max(q.x0 - c.x1, c.x0 - q.x1) < H * 0.75 && Math.max(q.y0 - c.y1, c.y0 - q.y1) < H * 0.12);
        const n = { comps: [c], x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1 };
        for (const q of hit) {
          groups.splice(groups.indexOf(q), 1);
          n.comps = n.comps.concat(q.comps); n.x0 = Math.min(n.x0, q.x0); n.x1 = Math.max(n.x1, q.x1); n.y0 = Math.min(n.y0, q.y0); n.y1 = Math.max(n.y1, q.y1);
        }
        groups.push(n);
      }
      for (const gr of groups) {
        const big = gr.comps.filter((c) => c.h > H * 0.42);
        if (!big.length || gr.x1 - gr.x0 > H * 5.2 || big.length > 7) continue;
        const tall = Math.max.apply(null, big.map((c) => c.h));
        if (tall < H * 0.62 && big.length > 1) continue;
        gr.side = side; gr.tall = tall; gr.slope = slope;
        gr.gap = side === 'left' ? edge - gr.x1 : gr.x0 - edge;
        out.push(gr);
      }
    }
    return out;
  }

  /** גזירת המספר, יישורו, והפרדה בין האותיות לנקודות. */
  function numberImage(g, gr, H) {
    const cx = (gr.x0 + gr.x1) / 2;
    const y0 = Math.min.apply(null, gr.comps.map((c) => c.y0)), y1 = Math.max.apply(null, gr.comps.map((c) => c.y1));
    const scale = 48 / H, pad = H * 0.35;
    const im = sampleRotated(g, cx, (y0 + y1) / 2, gr.slope, gr.x1 - gr.x0 + 2 * pad, y1 - y0 + 2 * pad, scale);
    const res = [];
    for (const k of [0.8, 0.9, 0.7]) {
      const bin = binarize(im, k, Math.max(im.w, im.h) >> 1);
      // רכיב שנוגע בשוליים שייך לסביבה, לא למספר.
      const cs = components(bin, im.w, im.h).filter((c) => c.area >= 12);
      const r = splitDots(cs, bin, im);
      if (r) res.push(r);
    }
    return res;
  }

  function splitDots(cs, bin, im) {
    if (!cs.length) return null;
    // גובה אות הוא כ-48 בתמונה הזו; אות ששברה לפסים לא תקטין אותו.
    const tall = Math.max(40, Math.max.apply(null, cs.map((c) => c.h)));
    const letters = cs.filter((c) => c.h > tall * 0.4 || c.w > tall * 0.45);
    if (!letters.length) return null;
    let lx0 = Math.min.apply(null, letters.map((c) => c.x0));
    // נקודות: קטנות, ומשמאל לאות האחרונה. שבר של אות נמצא מעליה או מתחתיה.
    const parts = letters.slice(), small = [];
    for (const c of cs) if (!letters.includes(c)) (c.cx < lx0 ? small : parts).push(c);
    // הנקודות הן השמאליות ביותר: אחת, או שתיים זו מעל זו. מה שנותר ביניהן לאותיות הוא שבר אות (כמו רגל של ג').
    small.sort((p, q) => p.cx - q.cx);
    const dots = [];
    let amud = null;
    if (small.length) {
      dots.push(small.shift());
      const mate = small.findIndex((c) => Math.abs(c.cx - dots[0].cx) < tall * 0.42 && Math.abs(c.cy - dots[0].cy) > tall * 0.33);
      if (mate >= 0) dots.push(small.splice(mate, 1)[0]);
      amud = dots.length === 2 ? 'b' : 'a';
      parts.push.apply(parts, small);
    }
    const box = {
      x0: Math.min.apply(null, parts.map((c) => c.x0)), x1: Math.max.apply(null, parts.map((c) => c.x1)),
      y0: Math.min.apply(null, parts.map((c) => c.y0)), y1: Math.max.apply(null, parts.map((c) => c.y1))
    };
    return { bin, w: im.w, h: im.h, box, amud, letters: parts.length, ink: inkOf(im, box, dots) };
  }

  const TH = 28;
  /** עוצמת הדיו 0..1 באזור האותיות בלבד, בלי הנקודות. */
  function inkOf(im, box, dots) {
    const v = Array.from(im.d).sort((a, b) => a - b), bg = v[Math.floor(v.length * 0.8)], fg = v[Math.floor(v.length * 0.02)];
    const span = Math.max(20, bg - fg), P = 3, w = box.x1 - box.x0 + 1 + 2 * P, h = box.y1 - box.y0 + 1 + 2 * P, d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x + box.x0 - P, Y = y + box.y0 - P;
      if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue;
      if (dots.some((c) => X >= c.x0 - 2 && X <= c.x1 + 2 && Y >= c.y0 - 2 && Y <= c.y1 + 2)) continue;
      d[y * w + x] = Math.min(1, Math.max(0, ((bg - im.d[Y * im.w + X]) / span - 0.12) / 0.6));
    }
    return { w, h, d };
  }

  /** תמונת המספר בגובה קבוע, אחרי תיקון הטיה, להשוואה מול הדוגמאות. */
  function normalizeNumber(n, shx, shy) {
    const a = n.ink, m = Math.ceil(Math.abs(shx || 0) * a.h / 2) + 1, q = Math.ceil(Math.abs(shy || 0) * a.w / 2) + 1;
    const W = a.w + 2 * m, H = a.h + 2 * q, t = new Float32Array(W * H);
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x - m, v = y - q;
      const X = u + (shx || 0) * (v - a.h / 2), Y = v + (shy || 0) * (u - a.w / 2), xi = Math.floor(X), yi = Math.floor(Y);
      if (xi < 0 || yi < 0 || xi >= a.w - 1 || yi >= a.h - 1) continue;
      const fx = X - xi, fy = Y - yi, p = yi * a.w + xi;
      const r = (a.d[p] * (1 - fx) + a.d[p + 1] * fx) * (1 - fy) + (a.d[p + a.w] * (1 - fx) + a.d[p + a.w + 1] * fx) * fy;
      t[y * W + x] = r;
      if (r > 0.45) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return null;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, w = Math.max(4, Math.round(bw * TH / bh)), d = new Float32Array(w * TH), S = 3;
    for (let y = 0; y < TH; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) s += t[(y0 + Math.floor((y + (j + 0.5) / S) * bh / TH)) * W + x0 + Math.floor((x + (i + 0.5) / S) * bw / w)];
      d[y * w + x] = s / (S * S);
    }
    return { w, h: TH, d };
  }
  function blur(d, w, h) {
    const t = new Float32Array(w * h), o = new Float32Array(w * h), K = [0.12, 0.23, 0.3, 0.23, 0.12];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0; for (let k = -2; k <= 2; k++) { const X = x + k; if (X >= 0 && X < w) s += d[y * w + X] * K[k + 2]; } t[y * w + x] = s;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0; for (let k = -2; k <= 2; k++) { const Y = y + k; if (Y >= 0 && Y < h) s += t[Y * w + x] * K[k + 2]; } o[y * w + x] = s;
    }
    return o;
  }
  function stretch(d, w, h, w2) {
    if (w === w2) return d;
    const o = new Float32Array(w2 * h);
    for (let x = 0; x < w2; x++) {
      const X = Math.min(w - 1.001, Math.max(0, (x + 0.5) * w / w2 - 0.5)), i = Math.floor(X), f = X - i;
      for (let y = 0; y < h; y++) o[y * w2 + x] = d[y * w + i] * (1 - f) + d[y * w + Math.min(w - 1, i + 1)] * f;
    }
    return o;
  }
  function ncc(a, b, w, h, sx, sy) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x + sx, Y = y + sy;
      const p = X >= 0 && X < w && Y >= 0 && Y < h ? a[Y * w + X] : 0, q = b[y * w + x];
      n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q;
    }
    const v = (aa - sa * sa / n) * (bb - sb * sb / n);
    return v > 0 ? (ab - sa * sb / n) / Math.sqrt(v) : 0;
  }

  const SHX = [0, -0.15, 0.15, -0.3, 0.3, 0.45, -0.45], SHY = [0, -0.08, 0.08];
  /** ציון התאמה (עד 1) של המספר לכל דף, כולל תיקון הטיה. templates: { דף: {w, d} } */
  function matchNumber(n, templates, allowed, rel) {
    // סבב גס על כל הדפים בלי הטיות קיצוניות, ואז סבב מלא רק על המועמדים המובילים.
    const rough = matchPass(n, templates, allowed, rel, [0, -0.25, 0.25], [0]).slice(0, 14).map((r) => r.daf);
    return matchPass(n, templates, (d) => rough.includes(d), rel, SHX, SHY);
  }
  function matchPass(n, templates, allowed, rel, SX, SY) {
    const best = {};
    for (const shx of SX) for (const shy of SY) {
      const nk = shx + '_' + shy, memo = n.memo || (n.memo = {});
      const e = memo[nk] || (memo[nk] = { norm: normalizeNumber(n, shx, shy), cache: {} }), norm = e.norm;
      if (!norm) continue;
      const pen = 0.06 * Math.abs(shx) + 0.15 * Math.abs(shy), cache = e.cache;
      for (const key in templates) {
        const daf = +key;
        if (allowed && !allowed(daf)) continue;
        // י' לבדה נמוכה משאר האותיות; בלי זה היא נראית כמו ו'.
        if (rel && (daf === 10 ? rel > 0.72 : rel < 0.55)) continue;
        const t = templates[key], r = norm.w / t.w;
        if (r > 1.5 || r < 0.62) continue;
        const o = cache[t.w] || (cache[t.w] = blur(stretch(norm.d, norm.w, TH, t.w), t.w, TH));
        const p = pen + 0.35 * Math.abs(Math.log(r));
        let s = ncc(o, t.d, t.w, TH, 0, 0);
        if (s > 0.35) for (const [sx, sy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) s = Math.max(s, ncc(o, t.d, t.w, TH, sx, sy));
        if (!(best[daf] >= s - p)) best[daf] = s - p;
      }
    }
    return Object.keys(best).map((d) => ({ daf: +d, s: best[d] })).sort((a, b) => b.s - a.s);
  }

  /** קריאת הדף והעמוד מהתמונה. מחזיר מועמדים מכל השורות, מהטוב לגרוע. */
  function readNumber(g, templates, allowed, cands) {
    const c = cands || headerCandidates(g), found = [], seen = new Set();
    c.lines.slice(0, 5).forEach((line, li) => {
      if (li > 1 && found.some((f) => f.li < 2 && f.s > 0.85 && f.dots === f.side)) return;
      for (const gr of numberClusters(line)) {
        const rel = gr.tall / line.h;
        if (rel < 0.4 || rel > 1.8) continue;
        for (const n of numberImage(g, gr, line.h)) {
          const id = [li, gr.side, gr.x0 >> 2, gr.x1 >> 2, n.amud, n.box.x0 >> 1, n.box.x1 >> 1, n.box.y0 >> 1, n.box.y1 >> 1].join();
          if (seen.has(id)) continue;
          seen.add(id);
          const m = matchNumber(n, templates, allowed, rel);
          if (!m.length || m[0].s < 0.5) continue;
          const side = gr.side === 'left' ? 'a' : 'b';
          // הצד והנקודות הם שני סימנים נפרדים לעמוד; כשהם סותרים הציון יורד.
          const agree = n.amud === side ? 0.05 : n.amud ? -0.2 : 0;
          found.push({ n, rel, line, li, side, dots: n.amud, amud: side, daf: m[0].daf, s: m[0].s, margin: m[0].s - (m[1] ? m[1].s : 0), total: m[0].s + agree - li * 0.02, alts: m.slice(0, 5) });
        }
      }
    });
    found.sort((a, b) => b.total - a.total);
    const best = found[0];
    if (best) best.sure = best.s >= 0.8 && best.margin >= 0.1 && best.dots === best.side;
    return { lines: c.lines.length, header: c.lines, found, best };
  }

  const api = { TH, median, binarize, components, textLines, fitLine, sampleRotated, headerCandidates, lineImage, numberClusters, numberImage, normalizeNumber, blur, stretch, matchNumber, readNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Vision = api;
})(typeof window !== 'undefined' ? window : globalThis);
