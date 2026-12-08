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

  // null when storage cannot be read: the caller then keeps what it shows.
  const stored = () => {
    try {
      return asTheme(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  };
  // Whether the page shows what storage holds. A choice that could not be
  // saved lives only on this page, and a return to it by Back keeps it.
  let synced = true;
  const follow = () => {
    const theme = stored();
    if (theme) {
      apply(theme);
      synced = true;
    }
  };

  apply(stored() ?? 'dark');

  // Set the switch up as soon as the page is parsed. DOMContentLoaded would
  // wait for the module scripts (app.js, cards.js), and a switch shown that
  // late moves the page under the reader wherever it takes a line of its own.
  const init = () => {
    buttons = [...document.querySelectorAll('[data-theme-choice]')];
    for (const b of buttons) {
      b.addEventListener('click', () => {
        const theme = b.dataset.themeChoice;
        try {
          localStorage.setItem(KEY, theme);
          synced = true;
        } catch {
          synced = false;
        }
        apply(theme);
      });
    }
    for (const group of document.querySelectorAll('.theme')) group.hidden = false;
    apply(root.dataset.theme);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('readystatechange', init, { once: true });
  } else {
    init();
  }

  // Another tab changed it: follow, so two open pages never disagree. Read
  // storage, not the event: when two tabs change it at once, a queued event
  // can carry a value this tab has since replaced.
  addEventListener('storage', (e) => {
    if (e.key === KEY) follow();
  });
  // A storage event reaches only a live page, so one kept in the back-forward
  // cache misses a choice made on the page the reader went on to. Back
  // restores it as it was: read the choice again.
  addEventListener('pageshow', (e) => {
    if (e.persisted && synced) follow();
  });
})();
