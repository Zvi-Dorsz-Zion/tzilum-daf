/* מתמונה אל מסכת, דף ועמוד. מנוע זיהוי הטקסט (Tesseract, עברית) רץ מקומית ונטען רק בשימוש הראשון. */
(function () {
  'use strict';
  const MAX_SIDE = 2200;
  let worker = null;

  function loadScript(src) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => no(new Error('טעינת מנוע הזיהוי נכשלה'));
      document.head.appendChild(s);
    });
  }
  function bytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function getWorker() {
    if (!worker) worker = (async () => {
      if (!window.Tesseract) await loadScript('vendor/tesseract.min.js');
      if (!window.DafOcr) await loadScript('vendor/ocr-data.js');
      // הכול ארוז בקובץ אחד ונטען מהזיכרון, כי דף של תוסף אינו יכול לטעון Worker מקובץ.
      const heb = 'self.DafHeb=Uint8Array.from(atob("' + window.DafOcr.heb + '"),function(c){return c.charCodeAt(0)});\n';
      const url = URL.createObjectURL(new Blob([heb, bytes(window.DafOcr.worker)], { type: 'text/javascript' }));
      return Tesseract.createWorker('heb', 1, { workerPath: url, workerBlobURL: false, langPath: 'http://127.0.0.1', cacheMethod: 'none', gzip: false });
    })().catch((e) => { worker = null; throw e; });
    return worker;
  }

  let templates = null;
  function getTemplates() {
    if (!templates) {
      templates = {};
      for (const k in window.DafNumbers) {
        const t = window.DafNumbers[k], b = atob(t.d), d = new Float32Array(b.length);
        for (let i = 0; i < b.length; i++) d[i] = b.charCodeAt(i) / 255;
        templates[k] = { w: t.w, d };
      }
    }
    return templates;
  }

  async function loadImage(url) {
    const blob = url instanceof Blob ? url : await (await fetch(url)).blob();
    const u = URL.createObjectURL(blob), im = new Image();
    try {
      // onload ולא decode(): decode נתקע בדף שאינו מוצג, למשל מיד אחרי החזרה מהמצלמה.
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = u; });
      return grayOf(im);
    } catch (e) { throw new Error('לא הצלחתי לפתוח את התמונה'); } finally { URL.revokeObjectURL(u); }
  }
  function grayOf(im) {
    const s = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, c.width, c.height);
    const p = g.getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height);
    for (let i = 0; i < d.length; i++) d[i] = (p[4 * i] * 77 + p[4 * i + 1] * 150 + p[4 * i + 2] * 29) >> 8;
    return { w: c.width, h: c.height, d };
  }
  function turn(g) { // רבע סיבוב עם כיוון השעון
    const d = new Uint8Array(g.d.length);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) d[x * g.h + (g.h - 1 - y)] = g.d[y * g.w + x];
    return { w: g.h, h: g.w, d };
  }
  function toCanvas(g, c) {
    c = c || document.createElement('canvas');
    c.width = g.w; c.height = g.h;
    const x = c.getContext('2d'), I = x.createImageData(g.w, g.h);
    for (let i = 0; i < g.d.length; i++) { I.data[4 * i] = I.data[4 * i + 1] = I.data[4 * i + 2] = g.d[i]; I.data[4 * i + 3] = 255; }
    x.putImageData(I, 0, 0);
    return c;
  }
  async function ocr(g, psm) {
    const w = await getWorker();
    await w.setParameters({ tessedit_pageseg_mode: psm });
    return (await w.recognize(toCanvas(g))).data.text;
  }
  const pause = () => new Promise((r) => setTimeout(r, 0));

  /** מחפש בין השורות הגדולות את זו שנקראת כראש דף. */
  async function findHeader(g, V, L) {
    const c = g.cands = V.headerCandidates(g);
    let best = null;
    for (const line of c.lines.slice(0, 6)) {
      const im = V.lineImage(g, line);
      if (im.w < 40 || im.w > 6000) continue;
      const text = await ocr(im, '7'), h = L.matchHeader(text);
      h.text = text.trim(); h.line = line;
      if (L.headerGood(h)) {
        const s = h.sim * Math.min(1, 0.6 + h.len / 40);
        if (!best || s > best.rank) { best = h; h.rank = s; }
        if (h.sim > 0.8 && h.len >= 12) break;
      }
    }
    return best;
  }

  /** אזור הגמרא שמתחת לראש הדף, לאימות לפי הטקסט. */
  function bodyRegion(g, line, V) {
    const cx = (line.x0 + line.x1) / 2, H = line.h, top = line.mid + H * 5, height = Math.min(H * 26, g.h - top);
    if (height < H * 4) return null;
    const a = line.fit.a, dy = height / 2 + H * 5;
    return V.sampleRotated(g, cx - a * dy, line.mid + dy, a, Math.min(g.w, H * 20), height, Math.min(1.6, 34 / H));
  }

  /**
   * options: { onStep(text), cancelled(), fallbackMasechet, pagesOf(masechet) → [{pos,text}] }
   * מחזיר { m, pos, sure, options, strip, header }.
   */
  async function scan(url, o) {
    const V = window.Vision, L = window.Locate, T = getTemplates(), step = o.onStep || (() => {});
    const stop = () => { if (o.cancelled && o.cancelled()) throw new Error('cancelled'); };
    step('פותח את התמונה');
    let g = await loadImage(url), header = null, base = g;
    step('קורא את ראש הדף');
    // התמונה יכולה להגיע שוכבת או הפוכה.
    for (let t = 0; t < 4 && !header; t++) {
      if (t) { g = turn(g); await pause(); }
      header = await findHeader(g, V, L);
      stop();
    }
    if (!header) g = base;
    let r = null, found = [];
    if (header) {
      // המספר ששייך לשורת הראש שנקראה קודם לכל מספר אחר בתמונה.
      const same = (l) => Math.abs(l.mid - header.line.mid) < header.line.h * 1.2 && l.x0 < header.line.x1 && l.x1 > header.line.x0;
      r = V.readNumber(g, T, null, { lines: g.cands.lines.filter(same) });
      found = r.found.map((f) => Object.assign({}, f, { li: 0, own: true }));
    }
    if (!found.length) { r = V.readNumber(g, T, null, g.cands); found = r.found; }
    await pause(); stop();
    const res = L.decide(header, found, (f, ok) => V.matchNumber(f.n, T, ok, f.rel), o.fallbackMasechet);
    res.header = header;
    const line = header ? header.line : r.best && r.best.line;
    if (line) res.strip = stripOf(g, line, r.best, V);

    if (!res.sure && line && res.masechtot.length === 1 && o.pagesOf) {
      const m = res.masechtot[0], region = bodyRegion(g, line, V);
      if (region) {
        step('מאמת לפי הטקסט שבדף');
        try {
          const text = await ocr(region, '6'); stop();
          const per = header ? header.perakim.filter((p) => p.m === m) : [];
          const pages = (await o.pagesOf(m)).filter((p) => !per.length || per.some((x) => p.pos >= x.from - 1 && p.pos <= x.to + 1));
          stop();
          mergeBody(res, m, L.matchBody(text, pages));
        } catch (e) { if (e.message === 'cancelled') throw e; /* האימות הוא תוספת; בלעדיו שואלים את המשתמש */ }
      }
    }
    return res;
  }

  function mergeBody(res, m, body) {
    const a = body[0], b = body[1];
    if (!a || a.s < 18 || (b && a.s < b.s * 1.5)) return;
    res.byText = a.pos;
    const seen = res.options.some((x) => x.pos === a.pos);
    res.options = [{ m, pos: a.pos, s: 1 }].concat(res.options.filter((x) => x.pos !== a.pos || x.m !== m));
    res.m = m; res.pos = a.pos;
    // בטוח רק כשגם המספר מתיישב עם הטקסט, או כשהטקסט חד-משמעי.
    res.sure = res.read && (seen || !b || a.s > b.s * 2.2);
  }

  function stripOf(g, line, num, V) {
    let x0 = line.x0, x1 = line.x1;
    if (num && num.line && Math.abs(num.line.mid - line.mid) < line.h) {
      const b = num.side === 'a' ? line.x0 - line.h * 12 : line.x1 + line.h * 12;
      x0 = Math.min(x0, b); x1 = Math.max(x1, b);
    }
    x0 = Math.max(0, x0); x1 = Math.min(g.w, x1);
    const cx = (x0 + x1) / 2;
    return V.sampleRotated(g, cx, line.fit.a * cx + line.fit.b, line.fit.a, x1 - x0, line.h * 3.4, Math.min(1.5, 1000 / (x1 - x0)));
  }

  window.Scan = { scan, ocr, toCanvas, warm: () => getWorker().catch(() => {}) };
})();
