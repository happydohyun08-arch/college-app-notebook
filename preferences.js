// Display preferences are shared across pages, independently of notebook data.
(() => {
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  let legacy;
  try { legacy = JSON.parse(read('college-app.v1'))?.lang; } catch {}
  const validLang = value => ['ko', 'en'].includes(value);
  const storedLang = read('college-app.lang');
  let lang = validLang(storedLang) ? storedLang : validLang(legacy) ? legacy : navigator.language?.startsWith('ko') ? 'ko' : 'en';
  let theme = read('college-app.theme');
  const media = matchMedia('(prefers-color-scheme: dark)');
  if (!['light', 'dark'].includes(theme)) theme = null;
  const apply = () => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = theme || (media.matches ? 'dark' : 'light');
    document.documentElement.style.colorScheme = document.documentElement.dataset.theme;
  };
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  window.displayPreferences = {
    get lang() { return lang; },
    get theme() { return document.documentElement.dataset.theme; },
    setLang(value) { if (!validLang(value)) return; lang = value; save('college-app.lang', value); apply(); },
    setTheme(value) { if (!['light', 'dark'].includes(value)) return; theme = value; save('college-app.theme', value); apply(); }
  };
  media.addEventListener('change', () => { if (!theme) apply(); });
  apply();
})();
