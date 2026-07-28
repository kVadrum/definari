// Definari — vanilla, no build. Fetches terms.json, filters live.
const results = document.getElementById('results');
const searchEl = document.getElementById('search');
const catsEl = document.getElementById('cats');
const countEl = document.getElementById('count');

let terms = [];
let categories = [];
let activeCat = 'All';
let query = '';

const norm = (s) => (s || '').toLowerCase();
const shortLabel = (c) => c.replace(/ —.*/, '').replace(/,.*/, '');

const matches = (t) => {
  if (activeCat !== 'All' && t.category !== activeCat) return false;
  if (!query) return true;
  const q = norm(query);
  return norm(t.term).includes(q) || norm(t.definition).includes(q) || norm(t.scope).includes(q);
};

function render() {
  const visible = terms.filter(matches);
  countEl.textContent = `${visible.length} of ${terms.length} terms`;
  results.replaceChildren();

  if (!visible.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'No terms match.';
    results.append(p);
    return;
  }

  const groups = {};
  for (const t of visible) (groups[t.category] ??= []).push(t);

  for (const cat of categories) {
    const list = groups[cat];
    if (!list?.length) continue;

    const sec = document.createElement('section');
    sec.className = 'group';

    const h = document.createElement('h2');
    h.textContent = cat;
    const gc = document.createElement('span');
    gc.className = 'gcount';
    gc.textContent = list.length;
    h.append(gc);
    sec.append(h);

    const dl = document.createElement('dl');
    for (const t of list) {
      const row = document.createElement('div');
      row.className = 'term';

      const dt = document.createElement('dt');
      dt.append(document.createTextNode(t.term));
      if (t.scope) {
        const b = document.createElement('span');
        b.className = 'scope';
        b.textContent = t.scope;
        dt.append(b);
      }

      const dd = document.createElement('dd');
      dd.textContent = t.definition;

      row.append(dt, dd);
      dl.append(row);
    }
    sec.append(dl);
    results.append(sec);
  }
}

function renderCats() {
  catsEl.replaceChildren();
  for (const c of ['All', ...categories]) {
    const btn = document.createElement('button');
    btn.className = 'chip' + (c === activeCat ? ' active' : '');
    btn.textContent = c === 'All' ? 'All' : shortLabel(c);
    btn.title = c;
    btn.addEventListener('click', () => {
      activeCat = c;
      renderCats();
      render();
    });
    catsEl.append(btn);
  }
}

searchEl.addEventListener('input', (e) => {
  query = e.target.value;
  render();
});

try {
  const res = await fetch('./terms.json');
  terms = await res.json();
  categories = [...new Set(terms.map((t) => t.category))];
  renderCats();
  render();
} catch (err) {
  const p = document.createElement('p');
  p.className = 'empty';
  p.append('Couldn’t load terms.json — run ');
  const code = document.createElement('code');
  code.textContent = 'npm run build';
  p.append(code, '.');
  results.replaceChildren(p);
  console.error(err);
}
