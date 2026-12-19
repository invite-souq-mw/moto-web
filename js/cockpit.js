'use strict';

// كل اللي بيترسم فوق الطريق: المدينة، العمارة، الأعمدة، صورة المقود، العدّاد، التحكم
class Cockpit {
  constructor() {
    this.backdrop = null; this.cockpitImg = null; this.bld = [];
    this.skyTop = [150, 152, 158];
    this.items = [];
    for (let i = 0; i < 110; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const r = Math.abs(Math.sin(i * 91.7) * 1000) % 1;
      this.items.push({
        z: i * 19 + (Math.abs(Math.sin(i * 7.3)) % 1) * 12,
        side,
        off: 5.4 + (Math.abs(Math.cos(i * 3.1)) % 1) * 5.5,
        type: r < 0.30 ? 0 : (r < 0.58 ? 1 : (r < 0.80 ? 2 : 3)),
        seed: r
      });
    }
    this.items.sort((a, b) => b.z - a.z);
  }

  setAssets(a) {
    this.backdrop = a.backdrop; this.cockpitImg = a.cockpit; this.bld = a.bld;
    // لون سما من أعلى صورة المدينة
    try {
      const c = document.createElement('canvas');
      c.width = 40; c.height = 8;
      const g = c.getContext('2d');
      g.drawImage(this.backdrop, 0, 0, 40, 8);
      const d = g.getImageData(0, 0, 40, 8).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
      r /= n; gg /= n; b /= n;
      this.skyTop = [r * 0.45 + 150 * 0.55, gg * 0.45 + 148 * 0.55, b * 0.45 + 150 * 0.55];
    } catch (e) { }
  }

  drawWorld2D(ctx, w, h, v, travel) {
    const hz = v.horizon;
    const skyH = [150, 147, 145];
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, hz + 2); ctx.clip();
    const gr = ctx.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, rgba(this.skyTop[0], this.skyTop[1], this.skyTop[2], 1));
    gr.addColorStop(0.45, rgba(skyH[0], skyH[1], skyH[2], 1));
    gr.addColorStop(1, rgba(skyH[0], skyH[1], skyH[2], 1));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, hz + 2);

    if (this.backdrop) {
      const drawW = w * 1.55;
      const drawH = drawW * this.backdrop.height / this.backdrop.width;
      let off = (v.posX * 26 + v.heading * 900) % drawW;
      if (off < 0) off += drawW;
      let x = -off;
      const baseY = hz + 2;
      while (x < w) {
        ctx.drawImage(this.backdrop, x, baseY - drawH, drawW, drawH);
        x += drawW - 2;
      }
    }
    ctx.restore();
  }

  drawStreet(ctx, w, h, v, travel) {
    if (!this.bld.length) return;
    const seg = 11.0, lat = 8.2, baseH = 15.0, span = seg * 30;
    for (let k = 30; k >= 0; k--) {
      const z0 = 5.0 + k * seg - (travel % span);
      const z1 = z0 + seg;
      if (z1 < 3.6) continue;
      const zz0 = z0 < 3.6 ? 3.6 : z0;
      for (const side of [-1, 1]) {
        const idx = ((k * 5 + (side < 0 ? 0 : 2)) % this.bld.length);
        const img = this.bld[idx];
        const p0 = project(side * lat, zz0, v, w, h);
        const p1 = project(side * lat, z1, v, w, h);
        if (!p0 || !p1) continue;
        const s0 = v.focal / zz0, s1 = v.focal / z1;
        const hh = baseH * (0.85 + 0.45 * (((k * 37) % 11) / 11));
        const nx = p0[0], ny = p0[1], fx = p1[0], fy = p1[1];
        const nty = ny - hh * s0, fty = fy - hh * s1;
        const a = zz0 < 45 ? 1 : (1 - min(1, (zz0 - 45) / 180) * 0.55);
        ctx.globalAlpha = a;
        // تقسيم المبنى لشرائح رأسية = منظور تقريبي
        const N = 8;
        for (let i = 0; i < N; i++) {
          const t0 = i / N, t1 = (i + 1) / N;
          const x0 = nx + (fx - nx) * t0, x1 = nx + (fx - nx) * t1;
          const top0 = nty + (fty - nty) * t0, top1 = nty + (fty - nty) * t1;
          const bot0 = ny + (fy - ny) * t0, bot1 = ny + (fy - ny) * t1;
          const sx = img.width * (side < 0 ? t0 : 1 - t1);
          const sw = Math.max(1, img.width * (t1 - t0));
          const dx = Math.min(x0, x1), dw = Math.abs(x1 - x0) + 0.6;
          const dy = Math.min(top0, top1), dh = Math.max(bot0, bot1) - dy;
          if (dw < 0.4 || dh < 1) continue;
          ctx.drawImage(img, sx, 0, sw, img.height, dx, dy, dw, dh);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  drawPoles(ctx, w, h, v, travel) {
    const span = 110 * 19;
    for (const it of this.items) {
      if (it.type !== 2) continue;
      let z = it.z - (travel % span);
      if (z < 0) z += span;
      if (z > 120 || z < 0.9) continue;
      const pr = project(it.side * it.off, z, v, w, h);
      if (!pr) continue;
      const x = pr[0], y = pr[1], s = pr[2];
      const fog = min(0.9, 1 - Math.exp(-z * 0.0115));
      const col = haze(88, 90, 92, fog * 0.92);
      ctx.strokeStyle = col;
      ctx.lineWidth = max(1, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - s * 0.28 * it.side, y - s * 6.6);
      ctx.lineTo(x - s * 1.6 * it.side, y - s * 6.7);
      ctx.stroke();
    }
  }

  drawCockpit(ctx, w, h, st) {
    ctx.save();
    ctx.translate(st.shakeX || 0, st.shakeY || 0);
    const g = ctx.createLinearGradient(0, h * 0.80, 0, h);
    g.addColorStop(0, 'rgba(4,6,9,0)');
    g.addColorStop(1, 'rgba(3,4,6,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.80, w, h * 0.20);
    if (this.cockpitImg) {
      const dstW = w * 1.22;
      const dstH = dstW * this.cockpitImg.height / this.cockpitImg.width;
      const left = (w - dstW) / 2;
      const top = h * 1.02 - dstH;
      ctx.drawImage(this.cockpitImg, left, top, dstW, dstH);
    }
    ctx.restore();
  }

  drawEffects(ctx, w, h, speedKmh, timeMs) {
    if (speedKmh > 22) {
      const a = min(0.16, (speedKmh - 22) / 500);
      ctx.strokeStyle = `rgba(235,240,245,${a})`;
      ctx.lineWidth = 1.1;
      const t = timeMs / 1000;
      for (let i = 0; i < 16; i++) {
        const yy = h * 0.30 + ((i * 41 + t * 300 * (0.4 + (i % 5) * 0.18)) % (h * 0.38));
        const xx = (i % 2 === 0 ? -1 : 1) * (w * 0.5 - 4) * (0.86 + ((i * 13) % 10) / 100);
        ctx.beginPath();
        ctx.moveTo(w / 2 + xx * 0.6, yy);
        ctx.lineTo(w / 2 + xx, yy - 10 - (i % 4) * 6);
        ctx.stroke();
      }
    }
    const g = ctx.createRadialGradient(w * 0.5, h * 0.62, h * 0.10, w * 0.5, h * 0.62, h * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // ===== العدّاد =====
  drawSpeedo(ctx, w, h, kmh, gear, gearLabel, smooth) {
    const r = w * 0.195;
    const cx = w * 0.5, cy = h * 0.505;
    const maxKmh = 140;
    const ang = (v) => (135 + clamp(v / maxKmh, 0, 1) * 270) * Math.PI / 180;

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(9,14,20,0.92)'; ctx.fill();
    const gg = ctx.createRadialGradient(cx, cy - r * 0.35, 1, cx, cy - r * 0.35, r * 1.15);
    gg.addColorStop(0, 'rgba(150,175,200,0.16)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg; ctx.fill();
    ctx.lineWidth = max(2, w * 0.006);
    ctx.strokeStyle = 'rgba(168,188,208,0.6)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

    // علامات
    for (let i = 0; i <= 14; i++) {
      const v = i * 10, a = ang(v), big = i % 4 === 0;
      const r1 = r * (big ? 0.74 : 0.80), r2 = r * 0.88;
      ctx.strokeStyle = big ? '#e8f0f8' : 'rgba(190,205,220,0.6)';
      ctx.lineWidth = big ? max(2, w * 0.0055) : max(1, w * 0.003);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
      if (big) text(ctx, fmtNum(v), cx + Math.cos(a) * r * 0.60, cy + Math.sin(a) * r * 0.60 + r * 0.06, r * 0.15, 'rgba(220,232,244,0.85)', 'center', true);
    }

    // قوس التقدّم
    ctx.strokeStyle = smooth > 105 ? '#ff5a3c' : '#ff9a45';
    ctx.lineWidth = max(3, w * 0.011);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.94, ang(0), ang(smooth), false);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // الرقم
    text(ctx, fmtNum(smooth), cx, cy + r * 0.52, r * 0.52, '#f4f8fc', 'center', true);
    text(ctx, 'كم/س', cx, cy + r * 0.73, r * 0.15, 'rgba(170,190,210,0.9)', 'center');
    // العقرب
    const a = ang(smooth);
    ctx.strokeStyle = '#ff6b2c';
    ctx.lineWidth = max(3, w * 0.009);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r * 0.16, cy - Math.sin(a) * r * 0.16);
    ctx.lineTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#f2f6fa';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6b2c';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.038, 0, Math.PI * 2); ctx.fill();


    // الغيار
    const gx = cx + r * 0.58, gy = cy + r * 0.60;
    const bw = r * 0.38, bh = r * 0.30;
    ctx.fillStyle = 'rgba(10,16,22,0.9)';
    roundRect(ctx, gx - bw / 2, gy - bh / 2, bw, bh, r * 0.08);
    ctx.fill();
    ctx.strokeStyle = gear === 0 ? 'rgba(120,170,220,0.9)' : 'rgba(255,150,80,0.9)';
    ctx.lineWidth = max(1.5, w * 0.004);
    roundRect(ctx, gx - bw / 2, gy - bh / 2, bw, bh, r * 0.08);
    ctx.stroke();
    text(ctx, gearLabel, gx, gy + r * 0.085, r * 0.20, gear === 0 ? '#9fd0ff' : '#ffc08a', 'center', true);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function haze(cr, cg, cb, f) {
  const t = clamp(f, 0, 1);
  return rgba(cr + (150 - cr) * t, cg + (146 - cg) * t, cb + (142 - cb) * t, 1);
}
