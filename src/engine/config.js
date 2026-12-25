import { DEFAULT_CONFIG } from '../shared.js';

var KEY = 'vanish.config';
var cfg = {
  ...DEFAULT_CONFIG,
};
var subs = new Set();
var ready = null;
function sanitize(raw) {
  let effects = ['none', 'erase', 'cover'];
  let r2 = raw && typeof raw == 'object' ? raw : {};
  return {
    effect: effects.includes(r2.effect) ? r2.effect : DEFAULT_CONFIG.effect,
    eraseLive: !!r2.eraseLive,
    grow: Math.min(40, Math.max(0, Number(r2.grow ?? DEFAULT_CONFIG.grow) || 0)),
    collapsed: !!r2.collapsed,
  };
}
var emit = () => subs.forEach((f) => f(cfg));
var getConfig = () => cfg;
var onConfig = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
function configReady() {
  return (ready ??= (async () => {
    try {
      let r2 = await chrome.storage.local.get(KEY);
      cfg = sanitize(r2[KEY]);
    } catch {
      cfg = {
        ...DEFAULT_CONFIG,
      };
    }
    emit();
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch[KEY]) {
        cfg = sanitize(ch[KEY].newValue);
        emit();
      }
    });
  })());
}
function setConfig(patch) {
  cfg = sanitize({
    ...cfg,
    ...patch,
  });
  emit();
  chrome.storage.local
    .set({
      [KEY]: cfg,
    })
    .catch(() => {});
}

export { getConfig, onConfig, configReady, setConfig };
