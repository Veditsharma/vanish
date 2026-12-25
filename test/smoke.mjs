// Loads the built extension in Chromium with a fake camera and walks the main flow:
// camera replaced -> room photo captured -> snap to gone -> snap back.
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const PLATE_Y = 75;
const MODES_Y = 108;
const html = `<!doctype html><title>Vanish test</title><video id="v" autoplay muted playsinline width="640"></video>
<script>navigator.mediaDevices.getUserMedia({video:{width:1280,height:720}}).then(s=>{window.stream=s;v.srcObject=s},e=>{window.err=String(e)})</script>`;
const server = http.createServer((_, res) => res.setHeader('content-type', 'text/html').end(html));
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const dist = path.resolve('dist');
const ctx = await chromium.launchPersistentContext('', {
  channel: process.env.CHROME_PATH ? undefined : 'chromium',
  executablePath: process.env.CHROME_PATH,
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});

try {
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);

  const canvas = 'canvas[id^="vanish-canvas-"]';
  await page.waitForSelector(canvas, { state: 'attached', timeout: 10000 });
  await page.waitForFunction((c) => document.querySelector(c)?.dataset.vanishBeat, canvas);
  assert.equal(await page.evaluate(() => window.stream.getVideoTracks()[0].readyState), 'live');
  console.log('ok  camera is routed through Vanish');

  // The panel lives in a closed shadow root, so click its buttons by position.
  const panel = await page.evaluate(() => {
    const el = [...document.documentElement.children].find((e) => e.style?.zIndex === '2147483647');
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  assert.ok(panel.w > 100, 'panel is visible');
  console.log('ok  panel is shown');

  // Difference between two output frames taken a moment apart: high when live, tiny when erased.
  const motion = () =>
    page.evaluate(async (c) => {
      const el = document.querySelector(c);
      const grab = () => {
        const o = new OffscreenCanvas(64, 36).getContext('2d');
        o.drawImage(el, 0, 0, 64, 36);
        return o.getImageData(0, 0, 64, 36).data;
      };
      const a = grab();
      await new Promise((r) => setTimeout(r, 400));
      const b = grab();
      return a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    }, canvas);
  const live = await motion();
  assert.ok(live > 0.5, `live output moves (${live.toFixed(2)})`);
  console.log('ok  live video passes through');

  // Offsets are measured from the panel's bottom edge, which keeps them clear of the status text.
  const click = (fromLeft, fromBottom) =>
    page.mouse.click(panel.x + panel.w * fromLeft, panel.y + panel.h - fromBottom);
  await click(0.5, PLATE_Y);
  await page.waitForTimeout(12000); // 5 s countdown, 15 frames, then the median
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-plate.png') });
  await click(0.5, MODES_Y);
  await page.waitForTimeout(700);
  const erased = await motion();
  assert.ok(erased < live / 2, `erased output is still (${erased.toFixed(2)} vs ${live.toFixed(2)})`);
  console.log('ok  room photo taken and erase shows a still room');

  await page.keyboard.press('Alt+Shift+KeyV');
  await page.waitForTimeout(3000);
  assert.ok((await motion()) > 0, 'output keeps running after snap');
  console.log('ok  snap runs');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-snap.png') });

  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.ok(!logs.some((l) => l.includes('[vanish]')), `no Vanish warnings:\n${logs.join('\n')}`);
  console.log('ok  no warnings');
} finally {
  await ctx.close();
  server.close();
}
