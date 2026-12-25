import { BEAT_ATTR, ENDED_ATTR, drawCover } from '../shared.js';
import { configReady, getConfig, setConfig } from './config.js';
import { getSegmenter, nextTimestamp } from './segmenter.js';
import { MaskProcessor } from './mask.js';
import { Compositor } from './compositor.js';
import { getPlate, setPlate, medianFrames, lockCamera } from './plate.js';

var PERSON_AREA_LIMIT = 0.01;
var VANISH_S = 2.6;
var APPEAR_S = 1.8;
var CAPTURE_FRAMES = 15;
var CAPTURE_GAP_MS = 100;
var CAPTURE_GIVE_UP_MS = 9000;
class Session {
  constructor(d) {
    this.d = d;
    this.canvas = document.getElementById(d.canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.full = new OffscreenCanvas(d.width, d.height);
    this.fctx = this.full.getContext('2d', {
      willReadFrequently: true,
    });
    this.video.muted = true;
    this.video.playsInline = true;
  }
  state = {
    status: 'starting',
    plate: 'none',
    plateMsg: '',
    countdown: 0,
    moved: false,
    fps: 0,
    ms: 0,
    delegate: '',
    area: 0,
    covered: true,
    why: 'starting',
    cameraLive: false,
    snap: 'idle',
    snapMsg: '',
    P: 0,
  };
  onEnd;
  breakFrames = false;
  // test hook: force frame failures
  canvas;
  ctx;
  video = document.createElement('video');
  stream = null;
  track = null;
  dead = false;
  maskCanvas = new OffscreenCanvas(320, 180);
  mctx = this.maskCanvas.getContext('2d', {
    willReadFrequently: true,
  });
  small = new OffscreenCanvas(160, 90);
  sctx = this.small.getContext('2d', {
    willReadFrequently: true,
  });
  full;
  fctx;
  masker = new MaskProcessor();
  rawMask = new Float32Array(57600);
  comp = null;
  plateVersion = -1;
  gain = [1, 1, 1];
  frame = 0;
  fails = 0;
  farCount = 0;
  cap = null;
  fpsT = performance.now();
  fpsN = 0;
  snap = {
    phase: 'idle',
    P: 0,
    dir: 1,
    needSnap: false,
  };
  holdP = null;
  lastT = performance.now();
  async start() {
    await configReady();
    try {
      let v2 = {
        width: {
          ideal: this.d.width,
        },
        height: {
          ideal: this.d.height,
        },
        frameRate: {
          ideal: this.d.frameRate,
        },
      };
      if (this.d.deviceId) {
        v2.deviceId = {
          exact: this.d.deviceId,
        };
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: v2,
        audio: false,
      });
      this.track = this.stream.getVideoTracks()[0];
      this.track.addEventListener('ended', () => this.end(true));
      this.video.srcObject = this.stream;
      await this.video.play();
    } catch (e2) {
      console.warn('[vanish] camera open failed', e2);
      this.state.status = 'error';
      this.state.why = 'camera unavailable';
      this.end(false);
      return;
    }
    this.state.cameraLive = true;
    try {
      this.comp = this.makeCompositor();
    } catch (e2) {
      console.warn('[vanish] compositor', e2);
    }
    this.loop();
  }
  makeCompositor() {
    let c2 = new Compositor(this.d.width, this.d.height);
    c2.onLost = () => {
      this.state.why = 'graphics context lost';
    };
    this.plateVersion = -1;
    return c2;
  }
  // ---- commands ----------------------------------------------------------------
  takePlate(seconds) {
    if (!this.cap) {
      this.state.plate = 'countdown';
      this.state.plateMsg = '';
      this.state.moved = false;
      this.cap = {
        phase: 'countdown',
        endsAt: performance.now() + seconds * 1000,
      };
    }
  }
  /** Thanos snap: person crumbles to dust (or, if already gone, reassembles). Needs the room photo. */
  toggleSnap() {
    let s2 = this.snap;
    if (s2.phase === 'idle') {
      if (!getPlate()) {
        this.state.snapMsg = 'Take a room photo first.';
        return;
      }
      if (getConfig().effect === 'erase') {
        setConfig({
          effect: 'none',
        });
      }
      s2.phase = 'vanish';
      s2.P = 0;
      s2.needSnap = true;
      s2.dir = Math.random() < 0.5 ? 1 : -1;
    } else if (s2.phase === 'gone') {
      s2.phase = 'appear';
      s2.needSnap = true;
      s2.dir = Math.random() < 0.5 ? 1 : -1;
    } else if (s2.phase === 'vanish') {
      s2.phase = 'appear';
      s2.needSnap = false;
    } else {
      s2.phase = 'vanish';
      s2.needSnap = false;
    }
    this.state.snapMsg = '';
    this.state.snap = s2.phase;
  }
  /** Drop any snap instantly (used when the user picks a mode button). */
  resetSnap() {
    this.snap.phase = 'idle';
    this.snap.P = 0;
    this.snap.needSnap = false;
    this.holdP = null;
    this.state.snap = 'idle';
    this.state.P = 0;
  }
  /** Test hook: freeze the vanish animation at progress P (null releases it). */
  holdSnap(P2) {
    if (P2 === null) {
      this.holdP = null;
      return;
    }
    this.resetSnap();
    this.snap.phase = 'vanish';
    this.snap.needSnap = true;
    this.snap.dir = 1;
    this.holdP = P2;
  }
  cancelPlate() {
    if (this.cap) {
      this.finishCapture('none', 'cancelled');
    }
  }
  // ---- loop --------------------------------------------------------------------
  loop() {
    if (this.dead) {
      return;
    }
    let done = false;
    let next = () => {
      if (!done) {
        done = true;
        clearTimeout(t2);
        this.tick();
        this.loop();
      }
    };
    let t2 = setTimeout(next, 250);
    this.video.requestVideoFrameCallback(next);
  }
  tick() {
    if (this.dead) {
      return;
    }
    if (!this.canvas.isConnected) {
      this.end(false);
      return;
    }
    let t0 = performance.now();
    try {
      if (this.breakFrames) {
        throw new Error('forced failure');
      }
      this.process(t0);
      this.fails = 0;
    } catch (e2) {
      this.fails++;
      this.cover('frame error');
      if (this.fails === 1) {
        console.warn('[vanish] frame failed', e2);
      }
      if (this.fails > 60) {
        this.state.status = 'error';
        return this.end(false);
      }
    }
    this.state.ms = Math.round((performance.now() - t0) * 10) / 10;
    this.fpsN++;
    if (t0 - this.fpsT > 1000) {
      this.state.fps = this.fpsN;
      this.fpsN = 0;
      this.fpsT = t0;
    }
  }
  cover(why) {
    drawCover(this.canvas);
    this.canvas.setAttribute(BEAT_ATTR, String(Date.now()));
    this.state.covered = true;
    this.state.why = why;
  }
  beat(why = '') {
    this.canvas.setAttribute(BEAT_ATTR, String(Date.now()));
    this.state.covered = false;
    this.state.why = why;
    this.state.status = 'live';
  }
  process(now) {
    let cfg2 = getConfig();
    let v2 = this.video;
    if (v2.readyState < 2 || !v2.videoWidth) {
      return;
    }
    this.frame++;
    let capturing = this.cap !== null && this.cap.phase !== 'computing';
    let plate = getPlate();
    let wantsMask =
      capturing ||
      (cfg2.effect === 'erase' && cfg2.eraseLive && !!plate) ||
      this.snap.phase !== 'idle';
    let dt2 = Math.min(0.1, (now - this.lastT) / 1000);
    this.lastT = now;
    let haveMask = false;
    if (wantsMask) {
      let s2 = getSegmenter();
      if (s2) {
        this.state.delegate = s2.delegate;
        this.mctx.drawImage(v2, 0, 0, 320, 180);
        let r2 = s2.seg.segmentForVideo(this.maskCanvas, nextTimestamp());
        let m2 = r2.confidenceMasks?.[0];
        if (m2) {
          let a2 = m2.getAsFloat32Array();
          if (a2.length === 57600) {
            this.rawMask.set(a2);
          } else {
            for (let y2 = 0; y2 < 180; y2++) {
              for (let x2 = 0; x2 < 320; x2++) {
                this.rawMask[y2 * 320 + x2] =
                  a2[
                    Math.floor((y2 * m2.height) / 180) * m2.width +
                      Math.floor((x2 * m2.width) / 320)
                  ];
              }
            }
          }
          haveMask = true;
        }
        r2.close();
        if (haveMask) {
          this.masker.process(this.rawMask, cfg2.grow, this.d.width);
          this.state.area = this.masker.area;
        }
      }
    }
    this.advanceCapture(now, haveMask);
    if (cfg2.effect === 'cover') {
      return this.cover('cover on');
    }
    if (this.snap.phase === 'idle' || !this.renderSnap(v2, now, dt2, haveMask, plate)) {
      if (cfg2.effect === 'none') {
        this.ctx.drawImage(v2, 0, 0, this.canvas.width, this.canvas.height);
        return this.beat('normal');
      }
      if (!plate) {
        return this.cover('no room photo yet');
      }
      if (!this.comp) {
        try {
          this.comp = this.makeCompositor();
        } catch {
          return this.cover('graphics unavailable');
        }
      }
      if (this.plateVersion !== plate.version) {
        this.comp.setPlate(plate.image);
        this.plateVersion = plate.version;
      }
      if (cfg2.eraseLive) {
        if (!haveMask) {
          return this.cover('loading person detection');
        }
        this.updateGain(plate.small, now);
        this.comp.draw(v2, this.masker.out, 1 /* ErasePatch */, this.gain, now / 1000, 0.03);
      } else {
        this.comp.draw(v2, null, 2 /* EraseStill */, [1, 1, 1], now / 1000, 0.03);
      }
      this.ctx.drawImage(this.comp.canvas, 0, 0);
      this.beat(cfg2.eraseLive ? 'erasing (live room)' : 'erasing (still room)');
    }
  }
  /** Snap states. Returns true when it drew the frame; false lets the normal path draw it. */
  renderSnap(v2, now, dt2, haveMask, plate) {
    let s2 = this.snap;
    if (!plate) {
      this.resetSnap();
      return false;
    }
    if (!haveMask) {
      if (s2.needSnap) {
        this.state.snapMsg = 'Loading person detection…';
        return false;
      } else {
        this.cover('loading person detection');
        return true;
      }
    }
    if (!this.comp) {
      try {
        this.comp = this.makeCompositor();
      } catch {
        this.cover('graphics unavailable');
        return true;
      }
    }
    if (this.plateVersion !== plate.version) {
      this.comp.setPlate(plate.image);
      this.plateVersion = plate.version;
    }
    if (s2.needSnap) {
      this.comp.setSnapshot(v2, this.masker.out);
      s2.needSnap = false;
      this.state.snapMsg = '';
    }
    if (this.holdP !== null) {
      s2.P = this.holdP;
    } else if (s2.phase === 'vanish') {
      s2.P += dt2 / VANISH_S;
      if (s2.P >= 1) {
        s2.P = 1;
        s2.phase = 'gone';
      }
    } else if (s2.phase === 'appear' && ((s2.P -= dt2 / APPEAR_S), s2.P <= 0)) {
      this.resetSnap();
      return false;
    }
    this.updateGain(plate.small, now);
    this.comp.draw(v2, this.masker.out, 1 /* ErasePatch */, this.gain, now / 1000, 0.03);
    if (s2.phase !== 'gone') {
      this.comp.drawSnap(s2.P, s2.dir);
    }
    this.ctx.drawImage(this.comp.canvas, 0, 0);
    this.state.snap = s2.phase;
    this.state.P = s2.P;
    this.beat('snap: ' + s2.phase);
    return true;
  }
  /** Brightness match + "camera moved" check, from background pixels only, every 5th frame. */
  updateGain(plateSmall, _now) {
    if (this.frame % 5) {
      return;
    }
    this.sctx.drawImage(this.video, 0, 0, 160, 90);
    let live = this.sctx.getImageData(0, 0, 160, 90).data;
    let mask = this.masker.out;
    let sl = [0, 0, 0];
    let sp = [0, 0, 0];
    let n2 = 0;
    for (let y2 = 0; y2 < 90; y2++) {
      for (let x2 = 0; x2 < 160; x2++) {
        if (mask[y2 * 2 * 320 + x2 * 2] > 6) {
          continue;
        }
        let i2 = (y2 * 160 + x2) * 4;
        n2++;
        for (let c2 = 0; c2 < 3; c2++) {
          sl[c2] += live[i2 + c2];
          sp[c2] += plateSmall[i2 + c2];
        }
      }
    }
    if (n2 < 3600) {
      return;
    }
    for (let c2 = 0; c2 < 3; c2++) {
      let g2 = Math.min(1.6, Math.max(0.6, sl[c2] / Math.max(1, sp[c2])));
      this.gain[c2] += (g2 - this.gain[c2]) * 0.15;
    }
    let diff = 0;
    for (let y2 = 0; y2 < 90; y2++) {
      for (let x2 = 0; x2 < 160; x2++) {
        if (mask[y2 * 2 * 320 + x2 * 2] > 6) {
          continue;
        }
        let i2 = (y2 * 160 + x2) * 4;
        for (let c2 = 0; c2 < 3; c2++) {
          diff += Math.abs(live[i2 + c2] - plateSmall[i2 + c2] * this.gain[c2]);
        }
      }
    }
    diff /= n2 * 3;
    if (diff > 30) {
      if (++this.farCount >= 30) {
        this.state.moved = true;
      }
    } else if (diff < 20) {
      this.farCount = 0;
      this.state.moved = false;
    }
  }
  // ---- room photo --------------------------------------------------------------
  advanceCapture(now, haveMask) {
    let c2 = this.cap;
    if (c2) {
      if (c2.phase === 'countdown') {
        this.state.countdown = Math.max(0, Math.ceil((c2.endsAt - now) / 1000));
        if (now >= c2.endsAt) {
          if (this.track) {
            lockCamera(this.track, true);
          }
          this.cap = {
            phase: 'capturing',
            frames: [],
            last: 0,
            startedAt: now,
          };
          this.state.plate = 'capturing';
        }
        return;
      }
      if (c2.phase === 'capturing') {
        if (now - c2.startedAt > CAPTURE_GIVE_UP_MS) {
          return this.finishCapture(
            'failed',
            "You're still in frame. Step fully out and try again.",
          );
        }
        if (!haveMask || now - c2.last < CAPTURE_GAP_MS) {
          return;
        }
        c2.last = now;
        if (this.masker.area > PERSON_AREA_LIMIT) {
          c2.frames.length = 0;
          return;
        }
        this.fctx.drawImage(this.video, 0, 0, this.d.width, this.d.height);
        c2.frames.push(this.fctx.getImageData(0, 0, this.d.width, this.d.height).data);
        if (c2.frames.length >= CAPTURE_FRAMES) {
          let frames = c2.frames;
          this.cap = {
            phase: 'computing',
          };
          this.state.plate = 'computing';
          if (this.track) {
            lockCamera(this.track, false);
          }
          medianFrames(frames, this.d.width, this.d.height)
            .then((img) => {
              setPlate(img);
              this.masker.reset();
              this.gain = [1, 1, 1];
              this.farCount = 0;
              this.finishCapture('ready', '');
            })
            .catch((e2) => this.finishCapture('failed', 'Could not build the room photo: ' + e2));
        }
      }
    }
  }
  finishCapture(state, msg) {
    this.cap = null;
    if (this.track) {
      lockCamera(this.track, false);
    }
    this.state.plate = state === 'none' && getPlate() ? 'ready' : state;
    this.state.plateMsg = msg;
  }
  // ---- end ---------------------------------------------------------------------
  end(trackEnded) {
    if (!this.dead) {
      this.dead = true;
      this.stream?.getTracks().forEach((t2) => t2.stop());
      this.video.srcObject = null;
      this.state.cameraLive = false;
      if (trackEnded && this.canvas.isConnected) {
        this.canvas.setAttribute(ENDED_ATTR, '1');
      }
      this.onEnd?.();
    }
  }
  /** Test hook and panel: install a plate without capturing. */
  usePlate(img) {
    setPlate(img);
    this.state.plate = 'ready';
  }
  get width() {
    return this.d.width;
  }
  get height() {
    return this.d.height;
  }
};

export { Session };
