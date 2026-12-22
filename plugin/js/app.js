(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), L = window.Locate, Lib = window.Lib;
  const APP_URL = 'https://github.com/Zvi-Dorsz-Zion/tzilum-daf/releases/latest/download/DafCamera.apk';
  let session = null; // שדה "איתור" שממתין לתוצאה
  let targets = [], picked = false, android = false, run = 0, waiting = null, booted = false;

  // ── איזה ספר לפתוח ──
  const key = (t) => t.prefix + t.suffix;
  function drawTargets(prefer) {
    const keep = prefer !== undefined ? prefer : $('target').value;
    $('target').replaceChildren(new Option('הגמרא', ''), ...targets.map((t) => new Option(t.prefix.replace(/ על (מסכת )?$/, '').trim() + t.suffix, key(t))));
    $('target').value = targets.some((t) => key(t) === keep) ? keep : '';
  }
  const target = () => targets.find((t) => key(t) === $('target').value) || null;
  async function refreshTargets(prefer) {
    const now = await Lib.openTargets();
    // מפרש שנבחר ונסגר בינתיים נשאר ברשימה.
    const cur = target();
    if (cur && !now.some((t) => key(t) === key(cur))) now.push(cur);
    targets = now;
    // מי שהגיע מתוך מפרש רוצה כנראה אותו; בחירה ידנית גוברת.
    const here = now.find((t) => t.current);
    drawTargets(picked ? undefined : prefer !== undefined ? prefer : here ? key(here) : undefined);
  }

  // ── תצוגה ──
  function busy(text) { $('busy').hidden = !text; $('busyText').textContent = text || ''; $('pick').disabled = $('shoot').disabled = !!text; }
  const name = (m, pos) => (m ? m + ' ' : '') + 'דף ' + L.heb(pos >> 1) + ' עמוד ' + (pos & 1 ? 'ב' : 'א');
  function show(title, note) { $('result').hidden = false; $('resTitle').textContent = title; $('resNote').textContent = note || ''; $('resNote').hidden = !note; $('options').replaceChildren(); }
  function addOption(text, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = text; b.onclick = fn;
    $('options').appendChild(b);
  }

  function fillManual(m, pos) {
    if (!$('mMasechet').options.length) $('mMasechet').replaceChildren(...L.Shas.map((s) => new Option(s.m, s.m)));
    if (m) $('mMasechet').value = m;
    fillDapim();
    if (pos) { $('mDaf').value = pos >> 1; $('mAmud').value = pos & 1 ? 'b' : 'a'; }
    $('manual').hidden = false;
  }
  function fillDapim() {
    const s = L.Shas.find((x) => x.m === $('mMasechet').value), keep = $('mDaf').value, o = [];
    for (let d = s.a >> 1; d <= s.z >> 1; d++) o.push(new Option(L.heb(d), d));
    $('mDaf').replaceChildren(...o);
    if (o.some((x) => x.value === keep)) $('mDaf').value = keep;
  }

  // ── פתיחה ──
  async function open(m, pos) {
    const t = target();
    fillManual(m, pos);
    try {
      const r = await Lib.openAt(t, m, pos);
      if (r.rif) show('נפתח: ' + name(m, pos), r.title + ' מסודר לפי דפי הרי"ף. נפתח בערך במקום המקביל, ' + name('', r.pos) + ' ברי"ף.');
      else show('נפתח: ' + name(m, pos), r.exact ? r.title : 'ב' + r.title + ' אין קטע על העמוד הזה, ולכן נפתח ' + name('', r.pos) + '.');
      Lib.set('last', { m, pos });
    } catch (e) {
      show(name(m, pos), e.message);
      if (e.missing) addOption('לפתוח את הגמרא', () => { $('target').value = ''; open(m, pos); });
    }
  }

  async function handle(file) {
    const id = ++run;
    $('result').hidden = true; $('manual').hidden = true;
    let res;
    try {
      const t = target();
      res = await window.Scan.scan(file.url, { onStep: (s) => { if (id === run) busy(s); }, cancelled: () => id !== run, pagesOf: Lib.pagesOf, fallbackMasechet: t ? t.m : null });
    } catch (e) {
      if (id !== run) return;
      busy('');
      show('לא הצלחתי לקרוא את התמונה', e.message);
      endField('לא הצלחתי לקרוא את התמונה');
      return fillManual();
    } finally { Lib.release(file.token); }
    if (id !== run) return;
    busy('');
    if (res.strip) window.Scan.toCanvas(res.strip, $('strip'));
    $('strip').hidden = !res.strip;
    if (await toField(res)) return;
    if (res.sure) return open(res.m, res.pos);
    const opts = res.options.filter((o) => o.m).slice(0, 5);
    fillManual(res.m || (res.masechtot.length === 1 ? res.masechtot[0] : null), res.pos);
    if (!opts.length) return show('לא זיהיתי את הדף', res.read && res.masechtot.length === 1 ? 'המסכת היא ' + res.masechtot[0] + '. בחרו את הדף, או צלמו שוב כך שהמספר ייראה.' : 'צלמו שוב כך שייראו מספר הדף ושם המסכת, או בחרו ידנית.');
    show('איזה דף זה?', 'הקריאה לא ברורה מספיק כדי לפתוח לבד.');
    opts.forEach((o) => addOption(name(o.m, o.pos), () => open(o.m, o.pos)));
  }

  // ── כפתור בחלון "איתור": הדף נכתב בשדה, והפתיחה נעשית שם ──
  function endField(text) {
    if (!session) return;
    Lib.field.end(session); session = null;
    if (text) Lib.message(text);
  }
  async function toField(res) {
    const id = session, m = res.m || (res.read && res.masechtot.length === 1 ? res.masechtot[0] : null);
    if (!id) return false;
    if (!m) { endField('לא זיהיתי את הדף. צלמו כך שייראו מספר הדף ושם המסכת.'); return false; }
    session = null;
    try { await Lib.field.write(id, m, res.pos, res.sure); } catch (e) { return false; } // החלון נסגר בינתיים: ממשיכים כרגיל
    if (!res.sure) Lib.message(res.pos ? 'הקריאה לא ברורה. בדקו שהדף שנכתב נכון.' : 'זיהיתי רק את המסכת. השלימו את הדף.');
    fillManual(m, res.pos);
    show(res.pos ? name(m, res.pos) : m, 'נכתב בשדה האיתור.');
    return true;
  }
  Otzaria.on('search.fieldAction.invoked', async (d) => {
    session = d.sessionId;
    // באיתור מחפשים מקור, ולכן שם פותחים את הגמרא ולא את המפרש הפתוח.
    picked = true; drawTargets('');
    await Lib.showSelf();
    Lib.field.busy(session, 'ממתין לתמונה');
    if (android && await Lib.get('camera')) shoot(); else pick();
  });
  Otzaria.on('search.fieldAction.stopRequested', () => { run++; waiting = null; busy(''); endField(); });
  Otzaria.on('search.fieldAction.ended', (d) => { if (d.sessionId === session) session = null; });

  async function pick() {
    try { const f = await Lib.pickImage(); if (f) handle(f); else endField(); } catch (e) { show('לא הצלחתי לפתוח את התמונה', e.message); endField(e.message); }
  }

  // ── מצלמה: אפליקציית העזר מצלמת, ובחזרה לאוצריא התמונה נמשכת ממנה ──
  async function shoot() {
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    waiting = { nonce, until: Date.now() + 10 * 60000 };
    busy('ממתין לתמונה');
    try { await Lib.startCamera(nonce); } catch (e) { waiting = null; busy(''); endField('אפליקציית העזר לא נפתחה'); $('helper').hidden = false; return show('אפליקציית העזר לא נפתחה', 'בדקו ש"מצלמת דף" מותקנת ושההגדרה בה מאושרת.'); }
    poll(nonce);
  }
  let timer = null;
  function poll(nonce) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!waiting || waiting.nonce !== nonce) return;
      if (Date.now() > waiting.until) { waiting = null; return busy(''); }
      if (!document.hidden) {
        const f = await Lib.cameraPhoto(nonce);
        if (f && waiting && waiting.nonce === nonce) { waiting = null; return handle(f); }
      }
      poll(nonce);
    }, 700);
  }
  /** צילום שהתחיל באפליקציית העזר עצמה, שפתחה אותנו בסיומו. */
  async function photoWaiting() {
    if (!android || waiting || !$('busy').hidden || !(await Lib.get('camera'))) return;
    for (let i = 0; i < 5 && !waiting; i++) {
      const f = await Lib.cameraPhoto('');
      if (f) return handle(f);
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  function cameraMode(on) { $('shoot').hidden = !(android && on); $('helper').hidden = !android || on; }

  // ── אוצריא ──
  Otzaria.on('theme.changed', (t) => window.applyTheme(t));
  Otzaria.on('reader.toolbar_item_clicked', (d) => {
    picked = true;
    const p = Lib.parseTitle(d.currentBook);
    if (p && p.prefix) {
      const t = { id: d.currentId, title: d.currentBook, m: p.m, prefix: p.prefix, suffix: p.suffix };
      targets = [t].concat(targets.filter((x) => key(x) !== key(t)));
      drawTargets(key(t));
    } else drawTargets('');
  });
  Otzaria.on('plugin.resumed', () => { refreshTargets(); photoWaiting(); if (waiting) poll(waiting.nonce); });
  Otzaria.on('plugin.suspended', () => { clearTimeout(timer); if (!waiting) picked = false; });
  Otzaria.on('plugin.boot', async (p) => {
    if (booted) return;
    booted = true;
    window.applyTheme(p.theme);
    android = !!(p.app && p.app.platform === 'android');
    cameraMode(!!(await Lib.get('camera')));
    await refreshTargets();
    photoWaiting();
    setTimeout(window.Scan.warm, 600);
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) photoWaiting(); });
  $('target').onchange = () => { picked = true; };
  $('pick').onclick = pick;
  $('shoot').onclick = shoot;
  $('cancel').onclick = () => { run++; waiting = null; busy(''); endField(); };
  $('appLink').textContent = APP_URL;
  $('getApp').onclick = () => Lib.openUrl(APP_URL).catch((e) => show('הקישור לא נפתח', e.message));
  $('copyApp').onclick = async (e) => {
    const b = e.currentTarget, ok = await Lib.copy(APP_URL);
    b.textContent = ok ? 'הקישור הועתק' : 'לא הועתק, אפשר לסמן אותו למטה';
    setTimeout(() => { b.textContent = 'העתקת הקישור'; }, 2500);
  };
  $('camOn').onclick = () => { Lib.set('camera', true); cameraMode(true); };
  $('mMasechet').onchange = fillDapim;
  $('mOpen').onclick = () => open($('mMasechet').value, +$('mDaf').value * 2 + ($('mAmud').value === 'b' ? 1 : 0));
  window.DafApp = { handle };
})();
