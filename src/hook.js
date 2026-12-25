import { ATTACH_EVENT, BEAT_ATTR, ENDED_ATTR, drawCover } from './shared.js';

(() => {
  let w = window;
  if (w.__vanishHooked || !navigator.mediaDevices?.getUserMedia) {
    return;
  }
  w.__vanishHooked = true;
  let md = navigator.mediaDevices;
  let realGUM = md.getUserMedia.bind(md);
  let counter = 0;
  function wrap(raw) {
    let rawVideo = raw.getVideoTracks()[0];
    if (!rawVideo) {
      return raw;
    }
    let settings = rawVideo.getSettings();
    let caps = rawVideo.getCapabilities?.() ?? {};
    let constraints = rawVideo.getConstraints();
    let label = rawVideo.label;
    let width = Math.min(settings.width || 1280, 1280);
    let height = Math.round(width * ((settings.height || 720) / (settings.width || 1280)));
    let id = 'v' + ++counter;
    let canvas = document.createElement('canvas');
    canvas.id = `vanish-canvas-${id}`;
    canvas.width = width;
    canvas.height = height;
    canvas.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;pointer-events:none';
    document.documentElement.appendChild(canvas);
    drawCover(canvas);
    let stopped = false;
    let rawStopped = false;
    let stopRaw = () => {
      if (!rawStopped) {
        rawStopped = true;
        rawVideo.stop();
      }
    };
    let outTrack = canvas.captureStream(30).getVideoTracks()[0];
    let realStop = outTrack.stop.bind(outTrack);
    let guard = setInterval(() => {
      let beat = Number(canvas.getAttribute(BEAT_ATTR) || 0);
      if (beat === 0 || Date.now() - beat > 1500) {
        drawCover(canvas);
      }
      if (beat > 0) {
        stopRaw();
      }
    }, 100);
    let observer = new MutationObserver(() => {
      if (canvas.hasAttribute(ENDED_ATTR)) {
        teardown();
        outTrack.dispatchEvent(new Event('ended'));
      }
    });
    observer.observe(canvas, {
      attributes: true,
      attributeFilter: [ENDED_ATTR],
    });
    function teardown() {
      if (!stopped) {
        stopped = true;
        clearInterval(guard);
        observer.disconnect();
        stopRaw();
        realStop();
        canvas.remove();
      }
    }
    outTrack.stop = teardown;
    rawVideo.addEventListener('ended', () => {
      teardown();
      outTrack.dispatchEvent(new Event('ended'));
    });
    Object.defineProperty(outTrack, 'label', {
      value: label,
    });
    outTrack.getSettings = () => ({
      ...settings,
      width,
      height,
    });
    outTrack.getCapabilities = () => caps;
    outTrack.getConstraints = () => constraints;
    outTrack.applyConstraints = async () => {};
    let detail = {
      id,
      canvasId: canvas.id,
      width,
      height,
      deviceId: settings.deviceId || '',
      frameRate: settings.frameRate || 30,
    };
    document.dispatchEvent(
      new CustomEvent(ATTACH_EVENT, {
        detail: JSON.stringify(detail),
      }),
    );
    return new MediaStream([outTrack, ...raw.getAudioTracks()]);
  }
  async function patched(constraints) {
    if (!constraints || !constraints.video) {
      return realGUM(constraints);
    }
    let raw = await realGUM(constraints);
    try {
      return wrap(raw);
    } catch {
      raw.getTracks().forEach((t) => t.stop());
      throw new DOMException('Could not start video source', 'NotReadableError');
    }
  }
  md.getUserMedia = patched;
  let nav = navigator;
  nav.webkitGetUserMedia &&= (c, ok, err) => patched.call(md, c).then(ok, err);
})();
