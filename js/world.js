'use strict';

// رندر الطريق بمنظور حقيقي — كل بكسل يحسب مكانه على الأرض ويسحب لون الأسفلت
class World {
  constructor() {
    this.tw = 256; this.th = 256;
    this.tex = new Uint32Array(this.tw * this.th).fill(0xff6a6a6a);
    this.ready = false;
  }

  loadTexture(img) {
    const c = document.createElement('canvas');
    c.width = this.tw; c.height = this.th;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, this.tw, this.th);
    const d = g.getImageData(0, 0, this.tw, this.th).data;
    for (let i = 0; i < this.tw * this.th; i++) {
      const r = d[i * 4] * 0.86, gg = d[i * 4 + 1] * 0.85, b = d[i * 4 + 2] * 0.82;
      this.tex[i] = (255 << 24) | ((r | 0) << 16) | ((gg | 0) << 8) | (b | 0);
    }
    this.ready = true;
  }

  render(imgData, w, h, v) {
    const f = v.focal, hz = v.horizon;
    const out = new Uint32Array(imgData.data.buffer);
    const tw = this.tw, th = this.th, tex = this.tex;

    // السما
    for (let y = 0; y < h && y < hz; y++) {
      const t = clamp((hz - y) / (h * 0.62), 0, 1);
      const tt = Math.pow(t, 0.78);
      const r = lerp(0.600, 0.470, tt) * 255;
      const g = lerp(0.585, 0.620, tt) * 255;
      const b = lerp(0.575, 0.720, tt) * 255;
      const col = (255 << 24) | ((r | 0) << 16) | ((g | 0) << 8) | (b | 0);
      const row = y * w;
      out.fill(col, row, row + w);
    }

    const fR = 0.560, fG = 0.500, fB = 0.430;
    const farCol = (255 << 24) | ((fR * 255 | 0) << 16) | ((fG * 255 | 0) << 8) | (fB * 255 | 0);
    const startY = max(0, hz | 0);

    for (let y = startY; y < h; y++) {
      const dy = y - hz;
      const z = dy <= 0.6 ? 900 : f * v.camH / dy;
      const row = y * w;
      if (z > 420) { out.fill(farCol, row, row + w); continue; }

      const xScale = z / f;
      const mpp = z / f;
      const fog = min(0.94, 1 - Math.exp(-z * 0.0052));
      const wgt = max(0.010, 1.1 * mpp);
      const zw = z + v.travel;
      const zBase = v.posX + v.heading * z + 0.5 * v.curve * z * z;
      const dash = ((zw / 9) - Math.floor(zw / 9)) < 0.55;
      const ty = ((zw * 0.30 * th) | 0) & (th - 1);
      const texRow = ty * tw;

      for (let x = 0; x < w; x++) {
        const lat = (x - w * 0.5) * xScale + zBase;
        const al = lat < 0 ? -lat : lat;
        const tx = ((lat * 0.30 * tw) | 0) & (tw - 1);
        const c = tex[texRow + tx];
        let r = (c >>> 16 & 0xff) / 255;
        let g = (c >>> 8 & 0xff) / 255;
        let b = (c & 0xff) / 255;

        // مسارات الكاوتش
        const trk = smoothstep(1.45, 0.95, abs(al - 1.15));
        const tf = 1 - trk * 0.16;
        r *= tf; g *= tf; b *= tf;

        // الحواف
        if (al > 3.12) {
          if (al < 3.42) {
            r = 0.42 + r * 0.7; g = 0.41 + g * 0.7; b = 0.39 + b * 0.7;
          } else {
            const k = 0.35 + g * 0.9;
            r = 0.62 * k; g = 0.56 * k; b = 0.46 * k;
          }
        }
        // خط النص وخطوط الحواف
        const centerLine = (al < 0.07 + wgt && dash) ? 1 : 0;
        const edgeLine = (al > 2.94 - wgt && al < 3.04 + wgt) ? 1 : 0;
        const mark = Math.max(centerLine, edgeLine) * 0.82;
        if (mark > 0) {
          r = lerp(r, 0.84, mark); g = lerp(g, 0.84, mark); b = lerp(b, 0.80, mark);
        }
        // لمعة قريبة من الأفق
        const sheen = Math.pow(max(0, 1 - z / 90), 4) * 0.05;
        r = lerp(r, 0.72, sheen); g = lerp(g, 0.70, sheen); b = lerp(b, 0.64, sheen);

        r = lerp(r, fR, fog); g = lerp(g, fG, fog); b = lerp(b, fB, fog);
        out[row + x] = (255 << 24) | ((r * 255 | 0) << 16) | ((g * 255 | 0) << 8) | (b * 255 | 0);
      }
    }
  }
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// إسقاط نفس الكاميرا — لعناصر جانب الطريق
function project(lateral, z, v, w, h) {
  if (z <= 0.3) return null;
  const lat = lateral - (v.posX + v.heading * z + 0.5 * v.curve * z * z);
  const x = w * 0.5 + v.focal * lat / z;
  const y = v.horizon + v.focal * v.camH / z;
  return [x, y, v.focal / z];
}
