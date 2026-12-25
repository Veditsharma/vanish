import { ImageSegmenter } from '@mediapipe/tasks-vision';

var ModuleFactory = self.ModuleFactory;
var url = (p2) => chrome.runtime.getURL(p2);
var pending = null;
var ready2 = null;
var failedAt = 0;
var lastTs = 0;
async function create() {
  let model = 'assets/selfie_segmenter.tflite';
  let fileset = {
    wasmBinaryPath: url('vendor/vision_wasm_internal.wasm'),
  };
  let last;
  for (let delegate of ['GPU', 'CPU']) {
    try {
      self.ModuleFactory = ModuleFactory;
      return {
        seg: await ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: url(model),
            delegate,
          },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        }),
        delegate,
      };
    } catch (e2) {
      last = e2;
    }
  }
  throw last;
}
function getSegmenter() {
  return ready2 || (ensureSegmenter(), null);
}
function ensureSegmenter() {
  return (
    pending ||
    (Date.now() - failedAt < 5000
      ? null
      : ((pending = create()
          .then((r2) => (ready2 = r2))
          .catch((e2) => {
            pending = null;
            failedAt = Date.now();
            console.warn('[vanish] segmenter failed', e2);
            throw e2;
          })),
        pending.catch(() => {}),
        pending))
  );
}
function nextTimestamp() {
  lastTs = Math.max(lastTs + 1, performance.now());
  return lastTs;
}

export { getSegmenter, nextTimestamp };
