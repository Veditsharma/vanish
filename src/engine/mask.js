class MaskProcessor {
  prev1 = new Float32Array(57600);
  prev2 = new Float32Array(57600);
  comb = new Float32Array(57600);
  tmp = new Float32Array(57600);
  out = new Uint8Array(57600);
  /** Fraction of pixels the model is confident are person, before any growing. */
  area = 0;
  reset() {
    this.prev1.fill(0);
    this.prev2.fill(0);
    this.out.fill(0);
    this.area = 0;
  }
  /** raw: LN floats from the model. growPx is in full-resolution pixels. */
  process(raw, growPx, fullWidth) {
    let { comb, tmp, prev1, prev2 } = this;
    let cnt = 0;
    for (let i2 = 0; i2 < 57600; i2++) {
      let v2 = raw[i2];
      if (v2 > 0.5) {
        cnt++;
      }
      comb[i2] = Math.max(v2, prev1[i2], prev2[i2]);
    }
    this.area = cnt / 57600;
    prev2.set(prev1);
    prev1.set(raw);
    let r2 = Math.max(0, Math.round((growPx * 320) / fullWidth));
    if (r2 > 0) {
      maxH(comb, tmp, r2);
      maxV(tmp, comb, r2);
    }
    boxH(comb, tmp, 2);
    boxV(tmp, comb, 2);
    for (let i2 = 0; i2 < 57600; i2++) {
      this.out[i2] = Math.min(255, Math.max(0, comb[i2] * 255));
    }
    return this.out;
  }
};
function maxH(src, dst, r2) {
  for (let y2 = 0; y2 < 180; y2++) {
    let row = y2 * 320;
    for (let x2 = 0; x2 < 320; x2++) {
      let m2 = 0;
      let a2 = Math.max(0, x2 - r2);
      let b2 = Math.min(319, x2 + r2);
      for (let k2 = a2; k2 <= b2; k2++) {
        let v2 = src[row + k2];
        if (v2 > m2) {
          m2 = v2;
        }
      }
      dst[row + x2] = m2;
    }
  }
}
function maxV(src, dst, r2) {
  for (let x2 = 0; x2 < 320; x2++) {
    for (let y2 = 0; y2 < 180; y2++) {
      let m2 = 0;
      let a2 = Math.max(0, y2 - r2);
      let b2 = Math.min(179, y2 + r2);
      for (let k2 = a2; k2 <= b2; k2++) {
        let v2 = src[k2 * 320 + x2];
        if (v2 > m2) {
          m2 = v2;
        }
      }
      dst[y2 * 320 + x2] = m2;
    }
  }
}
function boxH(src, dst, r2) {
  for (let y2 = 0; y2 < 180; y2++) {
    let row = y2 * 320;
    for (let x2 = 0; x2 < 320; x2++) {
      let s2 = 0;
      let n2 = 0;
      let a2 = Math.max(0, x2 - r2);
      let b2 = Math.min(319, x2 + r2);
      for (let k2 = a2; k2 <= b2; k2++) {
        s2 += src[row + k2];
        n2++;
      }
      dst[row + x2] = s2 / n2;
    }
  }
}
function boxV(src, dst, r2) {
  for (let x2 = 0; x2 < 320; x2++) {
    for (let y2 = 0; y2 < 180; y2++) {
      let s2 = 0;
      let n2 = 0;
      let a2 = Math.max(0, y2 - r2);
      let b2 = Math.min(179, y2 + r2);
      for (let k2 = a2; k2 <= b2; k2++) {
        s2 += src[k2 * 320 + x2];
        n2++;
      }
      dst[y2 * 320 + x2] = s2 / n2;
    }
  }
}

export { MaskProcessor };
