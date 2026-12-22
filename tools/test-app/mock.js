/* אוצריא מדומה: אותה צורת תשובות, על ספרים שהוכנו ב-build.py. כל קריאה נרשמת ב-calls. */
window.calls = []; window.store = {}; window.state = { currentBook: null, openTabs: [] }; window.photo = null; window.pickNext = null; window.wrongTop = null;
(function () {
  const H = {}, cache = {}, bare = (s) => s.replace(/["״׳']/g, '');
  const book = async (t) => cache[t] || (cache[t] = await (await fetch(SERVER + '/t/books/' + encodeURIComponent(t.replace(/"/g, '_')) + '.json')).json());
  const api = {
    'library.getBookToc': async (p) => (await book(p.bookId)).toc.map(([text, index]) => ({ text, index, level: 1 })),
    'library.getBookContent': async (p) => (await book(p.bookId)).text.slice(p.offset, p.offset + p.limit),
    'library.findBooks': async (p) => (await book('_titles')).filter((t) => bare(t).includes(bare(p.query))).slice(0, p.limit).map((title) => ({ bookId: title, title, type: 'text' })),
    'library.resolveRef': async (p) => [{ title: window.wrongTop || p.ref.split(' דף ')[0], reference: p.ref, index: 1, id: 1 }],
    'reader.getCurrentState': async () => window.state,
    'storage.get': async (p) => (p.key in store ? store[p.key] : null),
    'storage.set': async (p) => { store[p.key] = p.value; return true; },
    'network.fetchFile': async () => { if (!window.photo) throw new Error('אין תמונה'); const url = window.photo; window.photo = null; return { url, token: 't' }; },
    'fs.pickUserFile': async () => (window.pickNext ? { cancelled: false, url: window.pickNext, token: 't' } : { cancelled: true })
  };
  window.Otzaria = {
    on: (e, f) => (H[e] = H[e] || []).push(f), off() {},
    async call(m, p) {
      calls.push([m, p || {}]);
      try { return { success: true, data: api[m] ? await api[m](p || {}) : true, error: null }; } catch (e) { return { success: false, data: null, error: { code: 'error', message: String(e.message || e) } }; }
    }
  };
  window.fire = (e, d) => (H[e] || []).forEach((f) => f(d));
})();
