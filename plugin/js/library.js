/* כל הפניות לאוצריא: הספרים הפתוחים, תוכן העניינים, הפתיחה והמצלמה. */
(function () {
  'use strict';
  const L = window.Locate, CAM = 'http://127.0.0.1:45881';

  async function call(method, params) {
    const r = await Otzaria.call(method, params || {});
    if (!r || !r.success) { const e = new Error((r && r.error && r.error.message) || method); e.code = r && r.error && r.error.code; throw e; }
    return r.data;
  }

  const plain = (s) => String(s || '').replace(/["'״׳]/g, '').replace(/\s+/g, ' ').trim();
  const NAMES = L.Shas.map((s) => s.m).sort((a, b) => b.length - a.length);

  // ספרים שמודפסים על הרי"ף: "דף יב" שלהם הוא דף ברי"ף, ולא בגמרא.
  const ON_RIF = ['ריף', 'הגהות הבח על ריף', 'רן על', 'נימוקי יוסף על', 'מלחמת השם על', 'המאור הקטן על', 'המאור הגדול על', 'שלטי הגיבורים על',
    'חידושי אנשי שם על', 'הגהות מאלפס ישן על', 'הגהות חוות יאיר על', 'ספר הזכות על', 'רבינו אפרים על', 'רבינו יונה על', 'השגות הראבד', 'כתוב שם'];
  const NOT_ON_RIF = ['רן על נדרים', 'נימוקי יוסף על עבודה זרה'];
  const onRif = (prefix, m) => ON_RIF.includes(plain(prefix)) && !NOT_ON_RIF.includes(plain(prefix) + ' ' + m);
  /** העמוד ברי"ף שבו נמצאת הסוגיה של הדף הזה בגמרא, לפי טבלה. null: אין רי"ף על המסכת. */
  function rifPos(m, pos) {
    const t = window.DafRif[m];
    if (!t) return null;
    let r = t[0];
    for (let i = 0; i < t.length && t[i + 1] <= pos; i += 2) r = t[i];
    return r;
  }

  /** "רשב״א על עירובין" → { m: 'עירובין', prefix: 'רשב״א על ' }. הגמרא עצמה: prefix ריק. ספר שאינו על הבבלי: null. */
  function parseTitle(title) {
    const t = String(title || '').trim();
    for (const m of NAMES) {
      if (t === m) return { m, prefix: '', suffix: '' };
      // יש ספרים בכמה מהדורות: "תוספות רי״ד על עירובין מהדורא תנינא".
      const x = t.match(new RegExp('^(.* )' + m + '( מהדורא .*)?$'));
      if (!x) continue;
      if (/(ירושלמי|משנה|הלכות|תוספתא|יכין|בועז) $/.test(x[1])) return null;
      return { m, prefix: x[1], suffix: x[2] || '' };
    }
    return null;
  }

  /** הספרים הפתוחים שאפשר לפתוח לפי דף, הנוכחי ראשון. */
  async function openTargets() {
    const st = await call('reader.getCurrentState').catch(() => null), out = [];
    if (!st) return out;
    const add = (id, title, type, current) => {
      const p = type === 'text' || !type ? parseTitle(title) : null;
      if (p && p.prefix && !out.some((x) => x.prefix === p.prefix && x.suffix === p.suffix)) out.push({ id, title, m: p.m, prefix: p.prefix, suffix: p.suffix, current: !!current });
    };
    add(st.currentId, st.currentBook, st.currentType, true);
    (st.openTabs || []).forEach((t) => add(t.id, t.book || t.bookId, t.type));
    return out;
  }

  const tocs = {};
  async function toc(book) {
    const k = book.id || book.title;
    if (!tocs[k]) {
      const rows = await call('library.getBookToc', Object.assign({ bookId: book.title }, book.id ? { id: book.id } : {}));
      tocs[k] = rows.map((r) => ({ pos: L.parseDaf(r.text), index: r.index })).filter((r) => r.pos).sort((a, b) => a.pos - b.pos || a.index - b.index);
    }
    return tocs[k];
  }

  /** אותו מפרש על מסכת אחרת. שמות הספרים אינם אחידים בגרשיים ובמילה "מסכת". */
  async function sibling(target, m) {
    if (target.m === m) return { id: target.id, title: target.title };
    const norm = (s) => plain(s).replace(/ על מסכת /, ' על '), title = target.prefix + m + target.suffix, want = norm(title);
    for (const q of [title, plain(title)]) {
      const hit = (await call('library.findBooks', { query: q, limit: 50 }).catch(() => [])).find((b) => norm(b.title) === want && (!b.type || b.type === 'text'));
      if (hit) return { id: hit.id, title: hit.title };
    }
    return null;
  }

  /** missing: אפשר להציע לפתוח את הגמרא במקום המפרש. */
  const fail = (text, target) => Object.assign(new Error(text), { missing: !!target });

  /** פותח את הספר בדף ובעמוד. מחזיר { title, pos, exact, rif } או זורק שגיאה עם הסבר. */
  async function openAt(target, m, pos) {
    const book = target ? await sibling(target, m) : { title: m };
    if (!book) throw fail('לא נמצא בספרייה: ' + target.prefix + m + target.suffix, target);
    let rows;
    try { rows = await toc(book); } catch (e) { throw fail('לא הצלחתי לפתוח את ' + book.title + '. ייתכן שהוא אינו בספרייה שלכם.', target); }
    if (!rows.length) throw fail('בספר ' + book.title + ' אין חלוקה לדפים', target);
    const rif = !!target && onRif(target.prefix, m);
    if (rif) {
      pos = rifPos(m, pos);
      if (pos === null) throw fail(book.title + ' מסודר לפי דפי הרי"ף, ואי אפשר למצוא בו את הדף הזה', target);
    }
    let row = rows.find((r) => r.pos === pos);
    const exact = !!row;
    // מפרש שלא כתב על העמוד הזה: פותחים במקום האחרון שלפניו.
    if (!row) row = rows.filter((r) => r.pos < pos).pop() || rows[0];
    const ok = await call('reader.openBook', Object.assign({ bookId: book.title, type: 'text', index: row.index, navigateToPositionIfReused: true }, book.id ? { id: book.id } : {}));
    if (!ok) throw new Error('אוצריא לא פתחה את ' + book.title);
    return { title: book.title, pos: row.pos, exact, rif };
  }

  const pages = {};
  /** טקסט הגמרא מחולק לעמודים, לאימות. נטען רק כשהמספר לא נקרא בבירור. */
  function pagesOf(m) {
    if (!pages[m]) pages[m] = (async () => {
      let s = '';
      for (let off = 0; ;) {
        const t = await call('library.getBookContent', { bookId: m, offset: off, limit: 5000 });
        const part = typeof t === 'string' ? t : (t && (t.content || t.text)) || '';
        s += part; off += part.length;
        if (part.length < 5000) break;
      }
      const out = [], re = /(?:<h\d[^>]*>|^|\n)\s*(דף [א-ת"״]{1,5}[.:])\s*(?:<\/h\d>|\n|$)/g;
      let last = null, x;
      while ((x = re.exec(s))) {
        if (last) out.push({ pos: last.pos, text: s.slice(last.at, x.index) });
        last = { pos: L.parseDaf(x[1]), at: re.lastIndex };
      }
      if (last) out.push({ pos: last.pos, text: s.slice(last.at) });
      return out;
    })().catch((e) => { delete pages[m]; throw e; });
    return pages[m];
  }

  async function pickImage() {
    const r = await call('fs.pickUserFile', { title: 'בחירת צילום של דף', extensions: ['jpg', 'jpeg', 'png', 'webp'] });
    return r.cancelled ? null : r;
  }
  const release = (token) => { if (token) call('fs.revokeFile', { token }).catch(() => {}); };

  const startCamera = (nonce) => call('app.openUrl', { url: CAM + '/scan?n=' + nonce });
  /** התמונה מאפליקציית העזר, או null אם עוד אינה מוכנה. */
  async function cameraPhoto(nonce) {
    try { return await call('network.fetchFile', { url: CAM + '/photo.jpg' + (nonce ? '?n=' + nonce : ''), timeoutMs: 8000, maxBytes: 30 * 1024 * 1024 }); }
    catch (e) { return null; }
  }

  // ── שדה "איתור": כותבים בו את הדף, וכשהתוצאה הראשונה היא בדיוק הדף הזה גם פותחים אותה ──
  const field = {
    busy: (sessionId, tooltip) => call('search.setFieldActionState', { sessionId, state: 'busy', tooltip }).catch(() => {}),
    end: (sessionId, submit) => call('search.endFieldSession', { sessionId, submit: !!submit }).catch(() => {}),
    async write(sessionId, m, pos, sure) {
      const text = m + (pos ? ' דף ' + L.label(pos) : ' דף ');
      await call('search.setFieldText', { sessionId, text });
      let submit = false;
      if (sure && pos) {
        const top = (await call('library.resolveRef', { ref: text, limit: 1 }).catch(() => []))[0];
        submit = !!top && top.title === m && L.parseDaf(String(top.reference || '').replace(m, '').trim()) === pos;
      }
      await field.end(sessionId, submit);
      return submit;
    }
  };
  const showSelf = () => call('plugin.openSelf').catch(() => {});
  const message = (text) => call('ui.showMessage', { message: text }).catch(() => {});
  const openUrl = (url) => call('app.openUrl', { url });
  /** העתקה ללוח, עם דרך ישנה למקרה שהדפדפן חוסם. */
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* הדרך הישנה */ }
    const a = document.createElement('textarea');
    a.value = text; a.style.position = 'fixed'; a.style.opacity = '0';
    document.body.appendChild(a); a.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* לא נתמך */ }
    a.remove();
    return ok;
  }

  const get = (key) => call('storage.get', { key }).catch(() => null);
  const set = (key, value) => call('storage.set', { key, value }).catch(() => {});

  window.Lib = { field, showSelf, message, openUrl, copy, onRif, rifPos, parseTitle, openTargets, openAt, pagesOf, pickImage, release, startCamera, cameraPhoto, get, set };
})();
