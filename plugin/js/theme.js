/* מעביר את ערכת הנושא שאוצריא שולחת (צבעים, משטחים, ריווח, גבהים, גופן) למשתני ה-CSS של הדף. */
window.applyTheme = function (theme) {
  if (!theme || !theme.colorScheme || !theme.colorScheme.primary) return;
  const st = document.documentElement.style, put = (k, v) => { if (v !== undefined && v !== null && v !== '') st.setProperty(k, String(v)); };
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), px = (v) => (v == null ? v : v + 'px');
  for (const [k, v] of Object.entries(theme.colorScheme)) put('--color-' + kebab(k), v);
  for (const [k, v] of Object.entries(theme.spacing || {})) put('--space-' + k, px(v));
  const s = theme.surfaces || {}, t = theme.typography || {}, d = theme.density || {};
  for (const k of ['panel', 'card', 'topBar', 'regionBorder']) put('--surface-' + kebab(k), s[k]);
  put('--radius', px(theme.radius)); put('--top-bar-height', px(d.topBarHeight)); put('--field-height', px(d.fieldHeight));
  put('--font-ui', t.uiFont || (t.uiFontFamily && '"' + t.uiFontFamily + '", system-ui, sans-serif'));
  st.colorScheme = theme.mode === 'dark' ? 'dark' : 'light';
};
