// The page's theme: dark unless the reader has chosen light, whatever the
// system setting. Loaded as a plain script in <head>, ahead of the body, so the
// chosen theme is on <html> before the first paint and a light reader never
// sees a dark frame. CSS reads the attribute (styles.css, the dark block);
// print always takes the light tokens.
//
// The two buttons ship hidden and are shown here, so a page without script
// offers no control that does nothing. Storage can throw (blocked cookies,
// some private modes); the theme then lasts only for the page.
(() => {
  const KEY = 'definari-theme';
  // The two grounds' --paper (styles.css): read here, before the stylesheet
  // loads, so they cannot come from it. Change them with it.
  const PAPER = { dark: '#0d0c17', light: '#f2eee6' };
  const root = document.documentElement;
  const asTheme = (value) => (value === 'light' ? 'light' : 'dark');
  let buttons = [];

  const apply = (theme) => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[theme]);
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme));
  };

  let stored = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {}
  apply(asTheme(stored));

  document.addEventListener('DOMContentLoaded', () => {
    buttons = [...document.querySelectorAll('[data-theme-choice]')];
    for (const b of buttons) {
      b.addEventListener('click', () => {
        const theme = b.dataset.themeChoice;
        try {
          localStorage.setItem(KEY, theme);
        } catch {}
        apply(theme);
      });
    }
    for (const group of document.querySelectorAll('.theme')) group.hidden = false;
    apply(root.dataset.theme);
  });

  // Another tab changed it: follow, so two open pages never disagree.
  addEventListener('storage', (e) => {
    if (e.key === KEY) apply(asTheme(e.newValue));
  });
})();
