'use strict';

// أدوات مساعدة
const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function fmtNum(n) {
  const s = String(Math.round(n));
  let out = '';
  for (const c of s) out += (c >= '0' && c <= '9') ? AR[+c] : c;
  return out;
}
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const max = Math.max, min = Math.min, abs = Math.abs;

function rgba(r, g, b, a) { return `rgba(${r | 0},${g | 0},${b | 0},${a})`; }

// نص عربي
function text(ctx, s, x, y, size, color, align = 'right', bold = false) {
  ctx.save();
  ctx.font = `${bold ? '700 ' : '400 '}${size}px "Tahoma","Geeza Pro","Segoe UI",sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align === 'center' ? 'center' : (align === 'left' ? 'left' : 'right');
  ctx.direction = 'rtl';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
  ctx.restore();
}

// لف النص العربي على عرض معيّن
function wrapText(ctx, s, xRight, yStart, maxW, size, color, lineH) {
  ctx.save();
  ctx.font = `400 ${size}px "Tahoma","Geeza Pro","Segoe UI",sans-serif`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = color;
  let line = '';
  let y = yStart;
  for (const word of s.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, xRight, y);
      y += lineH || size * 1.45;
      line = word;
    } else line = test;
  }
  if (line) { ctx.fillText(line, xRight, y); y += lineH || size * 1.45; }
  ctx.restore();
  return y;
}

function measure(ctx, s, size) {
  ctx.save();
  ctx.font = `400 ${size}px "Tahoma","Geeza Pro","Segoe UI",sans-serif`;
  const w = ctx.measureText(s).width;
  ctx.restore();
  return w;
}
