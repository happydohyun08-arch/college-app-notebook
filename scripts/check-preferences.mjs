import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync(new URL('../preferences.js', import.meta.url), 'utf8');
const storage = new Map();
function page({ blocked = false, systemDark = false } = {}) {
  const root = { dataset: {}, style: {} };
  const context = { window: {}, document: { documentElement: root }, navigator: { language: 'ko-KR' },
    matchMedia: () => ({ matches: systemDark, addEventListener() {} }),
    localStorage: { getItem(k) { if (blocked) throw Error('blocked'); return storage.get(k) ?? null; },
      setItem(k, v) { if (blocked) throw Error('blocked'); storage.set(k, v); } } };
  vm.runInNewContext(code, context);
  return { prefs: context.window.displayPreferences, root };
}
for (const lang of ['ko', 'en']) for (const theme of ['light', 'dark']) {
  const first = page();
  first.prefs.setLang(lang); first.prefs.setTheme(theme);
  const destination = page();
  assert.equal(destination.prefs.lang, lang);
  assert.equal(destination.root.lang, lang);
  assert.equal(destination.root.dataset.theme, theme);
}
assert.equal(storage.has('college-app.v1'), false, 'display choices do not create notebook data');
const blocked = page({ blocked: true });
blocked.prefs.setLang('en'); blocked.prefs.setTheme('dark');
assert.equal(blocked.root.lang, 'en');
assert.equal(blocked.root.dataset.theme, 'dark');
storage.set('college-app.lang', 'invalid'); storage.set('college-app.theme', 'invalid');
assert.equal(page({ systemDark: true }).prefs.theme, 'dark');
assert.equal(page().prefs.lang, 'ko');
assert.equal(page({ systemDark: false }).prefs.theme, 'dark', 'new visitors get Studio dark mode');
storage.set('college-app.v1', JSON.stringify({ lang: 'en' }));
assert.equal(page().prefs.lang, 'en', 'migrates existing notebook language');
console.log('Display preference navigation and storage checks passed');
