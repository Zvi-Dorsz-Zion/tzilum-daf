/* מעביר את ערכת הנושא שאוצריא שולחת למשתני ה-CSS של הדף. */
window.applyTheme = function (theme) {
  if (!theme || !theme.colorScheme || !theme.colorScheme.primary) return;
  const st = document.documentElement.style, put = (k, v) => { if (v !== undefined && v !== null && v !== '') st.setProperty(k, String(v)); };
  for (const [k, v] of Object.entries(theme.colorScheme)) put('--color-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), v);
  const s = theme.surfaces || {}, t = theme.typography || {}, d = theme.density || {};
  put('--surface-panel', s.panel); put('--surface-card', s.card); put('--surface-top-bar', s.topBar); put('--surface-region-border', s.regionBorder);
  if (theme.radius != null) put('--radius', theme.radius + 'px');
  if (d.topBarHeight) put('--top-bar-height', d.topBarHeight + 'px');
  put('--font-ui', t.uiFont || (t.uiFontFamily && '"' + t.uiFontFamily + '", system-ui, sans-serif'));
  st.colorScheme = theme.mode === 'dark' ? 'dark' : 'light';
};
