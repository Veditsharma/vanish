var current = null;
var version = 0;
var getPlate = () => current;
function setPlate(image) {
  let c2 = new OffscreenCanvas(image.width, image.height);
  c2.getContext('2d').putImageData(image, 0, 0);
  let sc2 = new OffscreenCanvas(160, 90).getContext('2d', {
    willReadFrequently: true,
  });
  sc2.drawImage(c2, 0, 0, 160, 90);
  current = {
    image,
    small: sc2.getImageData(0, 0, 160, 90).data,
    version: ++version,
  };
  return current;
}
async function medianFrames(frames, w2, h2) {
  let n2 = frames.length;
  let out = new Uint8ClampedArray(w2 * h2 * 4);
  let tmp = new Uint8Array(n2);
  let total = w2 * h2;
  let CH = 40000;
  for (let s2 = 0; s2 < total; s2 += CH) {
    let e2 = Math.min(total, s2 + CH);
    for (let p2 = s2; p2 < e2; p2++) {
      let o2 = p2 * 4;
      for (let c2 = 0; c2 < 3; c2++) {
        for (let k2 = 0; k2 < n2; k2++) {
          let v2 = frames[k2][o2 + c2];
          let j2 = k2;
          while (j2 > 0 && tmp[j2 - 1] > v2) {
            tmp[j2] = tmp[j2 - 1];
            j2--;
          }
          tmp[j2] = v2;
        }
        out[o2 + c2] = tmp[n2 >> 1];
      }
      out[o2 + 3] = 255;
    }
    await new Promise((r2) => setTimeout(r2, 0));
  }
  return new ImageData(out, w2, h2);
}
function lockCamera(track, lock) {
  try {
    let caps = track.getCapabilities?.() ?? {};
    let s2 = track.getSettings();
    let adv = {};
    let pick = (mode, val) => {
      if (Array.isArray(caps[mode])) {
        if (lock && caps[mode].includes('manual') && s2[val] != null) {
          adv[mode] = 'manual';
          adv[val] = s2[val];
        } else if (!lock && caps[mode].includes('continuous')) {
          adv[mode] = 'continuous';
        }
      }
    };
    pick('exposureMode', 'exposureTime');
    pick('whiteBalanceMode', 'colorTemperature');
    pick('focusMode', 'focusDistance');
    if (Object.keys(adv).length) {
      track
        .applyConstraints({
          advanced: [adv],
        })
        .catch(() => {});
    }
  } catch {}
}

export { getPlate, setPlate, medianFrames, lockCamera };
