// Bundles src/ into dist/, a folder Chrome can load with "Load unpacked".
// --dev also enables the extension on localhost, which the smoke test needs.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const dev = process.argv.includes('--dev');
const wasm = 'node_modules/@mediapipe/tasks-vision/wasm';

await rm('dist', { recursive: true, force: true });
await mkdir('dist/vendor', { recursive: true });
await mkdir('dist/assets', { recursive: true });

await build({
  entryPoints: { hook: 'src/hook.js', engine: 'src/engine/index.js' },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome116',
});

for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await cp(`${wasm}/${f}`, `dist/vendor/${f}`);
}
await cp('models/selfie_segmenter.tflite', 'dist/assets/selfie_segmenter.tflite');
await cp('LICENSE', 'dist/LICENSE');
await cp('THIRD_PARTY_NOTICES.md', 'dist/THIRD_PARTY_NOTICES.md');

const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
if (dev) {
  const local = ['http://127.0.0.1/*', 'http://localhost/*'];
  manifest.host_permissions.push(...local);
  for (const s of manifest.content_scripts) s.matches.push(...local);
}
await writeFile('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(`Built dist/${dev ? ' (dev: localhost enabled)' : ''}`);
