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
  const PAPER = { dark: '#0d0c17', light: '#f2eee6' };
  const root = document.documentElement;

  const stored = () => {
    try {
      return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  };

  const apply = (theme) => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[theme]);
    for (const b of document.querySelectorAll('[data-theme-choice]')) {
      b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme));
    }
  };

  apply(stored());

  document.addEventListener('DOMContentLoaded', () => {
    for (const b of document.querySelectorAll('[data-theme-choice]')) {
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
    if (e.key === KEY) apply(stored());
  });
})();
