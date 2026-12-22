/* מריץ את כל התמונות שב-expected.json ואת כפתור "איתור", ומדפיס ליומן. התוצאה גם ב-window.RESULT. */
(async () => {
  const $ = (i) => document.getElementById(i), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], errors = [];
  window.onerror = (m) => errors.push(m); window.onunhandledrejection = (e) => errors.push(String(e.reason));
  const url = (n) => SERVER + '/t/photos/' + n + '.jpg', ok = (name, good, text) => out.push((good ? 'תקין ' : 'נכשל ') + name + ' | ' + text);
  const last = (m) => calls.filter((c) => c[0] === m).map((c) => c[1]).pop();
  const idle = async () => { await sleep(1200); for (let i = 0; i < 400 && !$('busy').hidden; i++) await sleep(300); await sleep(500); };
  fire('plugin.boot', { theme: { colorScheme: {} }, app: { platform: 'android' } }); await sleep(400);
  const names = Object.keys(EXPECTED), first = names.find((n) => EXPECTED[n]);
  for (const n of names) {
    const t = performance.now(); calls.length = 0;
    await DafApp.handle({ url: url(n) });
    const title = $('resTitle').textContent, opened = last('reader.openBook');
    ok(n, EXPECTED[n] ? title === 'נפתח: ' + EXPECTED[n] && !!opened : !opened, title + ' ' + Math.round(performance.now() - t) + 'ms');
  }
  const masechet = EXPECTED[first].split(' דף ')[0];
  const find = async (id, set) => { calls.length = 0; window.photo = window.pickNext = window.wrongTop = null; set(); fire('search.fieldAction.invoked', { actionId: 'find-by-photo', sessionId: id, field: 'findRef', text: '' }); await idle(); return { text: (last('search.setFieldText') || {}).text, end: last('search.endFieldSession') }; };
  let r = await find('a', () => { window.pickNext = url(first); });
  ok('איתור: זיהוי בטוח', !!r.text && r.text.startsWith(masechet) && r.end.submit === true, JSON.stringify(r));
  r = await find('b', () => { window.pickNext = url(first); window.wrongTop = 'ספר אחר'; });
  ok('איתור: תוצאה ראשונה אחרת אינה נפתחת', !!r.text && r.end.submit === false, JSON.stringify(r));
  r = await find('c', () => {});
  ok('איתור: ביטול', !r.text && !!r.end && r.end.submit === false, JSON.stringify(r));
  store.camera = true;
  r = await find('d', () => { window.photo = url(first); });
  ok('איתור: מצלמה', !!r.text && /^http:\/\/127\.0\.0\.1:45881\/scan\?n=[0-9a-f]{24}$/.test((last('app.openUrl') || {}).url), JSON.stringify(r));
  ok('רוחב', document.documentElement.scrollWidth <= innerWidth, String(innerWidth));
  ok('שגיאות', !errors.length, errors.join(' ; '));
  window.RESULT = out; console.log('DAF ' + out.join('\nDAF ') + '\nDAF END');
  if (!SERVER) fetch('/t/result.json', { method: 'POST', body: JSON.stringify(out) });
})();
