// The colophon's version comes from a constant in public/app.js, because the
// page has no build step that could read package.json. A release that updates
// only package.json would leave the live site naming a release it is not, so
// this compares the two on every push.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('the version public/app.js shows matches package.json', () => {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const shown = readFileSync(join(root, 'public', 'app.js'), 'utf8').match(/^const VERSION = '([^']+)';$/m);
  assert.ok(shown, "public/app.js has no `const VERSION = '…';` line");
  assert.equal(shown[1], version);
});
