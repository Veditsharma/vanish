import { ATTACH_EVENT } from '../shared.js';
import { configReady } from './config.js';
import { createPanel } from './panel.js';
import { Session } from './session.js';

var sessions = new Set();
var active = () => [...sessions].at(-1) ?? null;
var panel = null;
configReady();
function valid(d) {
  return (
    d &&
    typeof d.id == 'string' &&
    typeof d.canvasId == 'string' &&
    d.width >= 16 &&
    d.width <= 4096 &&
    d.height >= 16 &&
    d.height <= 4096
  );
}
document.addEventListener(ATTACH_EVENT, (ev) => {
  let d;
  try {
    d = JSON.parse(ev.detail);
  } catch {
    return;
  }
  if (!valid(d) || !(document.getElementById(d.canvasId) instanceof HTMLCanvasElement)) {
    return;
  }
  let s2 = new Session(d);
  sessions.add(s2);
  s2.onEnd = () => sessions.delete(s2);
  (panel ??= createPanel(active)).show();
  s2.start();
});
document.addEventListener(
  'keydown',
  (e2) => {
    if (e2.isTrusted && e2.altKey && e2.shiftKey && e2.code === 'KeyV') {
      active()?.toggleSnap();
      e2.preventDefault();
    }
  },
  true,
);
