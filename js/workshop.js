'use strict';

// ============ ورشة الصيانة: شغل بالإيد ============
const WS_TOOLS_BASE = [
  { id: 'hand', label: 'إيد' }
];

const WS_JOBS = {
  spark: {
    part: 'البوجيه',
    tools: [{ id: 'hand', label: 'إيد' }, { id: 'wrench16', label: 'مفتاح ١٦' }, { id: 'wrench', label: 'إنجليزي' }, { id: 'plier', label: 'بنسة' }, { id: 'newplug', label: 'بوجيه جديد' }],
    steps: [
      { act: 'tool', tool: 'hand', tip: 'اسحب كابل البوجيه بإيدك', ok: 'الكابل اتفك', vis: { capOn: false } },
      { act: 'turn', tool: 'wrench16', need: 3, tip: 'حط مفتاح ١٦ على البوجيه ولف' },
      { act: 'tool', tool: 'hand', tip: 'اسحب البوجيه بره', ok: 'البوجيه طلع مليان كربون', vis: { partOut: true } },
      { act: 'tool', tool: 'newplug', tip: 'هات البوجيه الجديد وركّبه', ok: 'البوجيه الجديد في مكانه', vis: { partOut: false, fresh: true } },
      { act: 'turn', tool: 'wrench16', need: 3, dir: -1, tip: 'اقفل البوجيه الجديد بالمفتاح' },
      { act: 'tool', tool: 'hand', tip: 'رجّع الكابل على البوجيه', ok: 'الكابل رجع', vis: { capOn: true } },
      { act: 'tap', tool: 'start', tip: 'دوس مارش ودوّر', ok: 'الموتور لقط والورشة هديت' }
    ]
  },
  air: {
    part: 'فلتر الهوا',
    tools: [{ id: 'hand', label: 'إيد' }, { id: 'screwdriver', label: 'مفك' }, { id: 'wrench16', label: 'مفتاح ١٦' }, { id: 'plier', label: 'بنسة' }, { id: 'newfilter', label: 'فلتر جديد' }],
    steps: [
      { act: 'turn', tool: 'screwdriver', need: 2, tip: 'فك مسماري غطا علبة الفلتر بالمفك', ok: 'الغطا اتفك', vis: { coverOn: false } },
      { act: 'tool', tool: 'hand', tip: 'اسحب الفلتر القديم براحة', ok: 'الفلتر مليان تراب', vis: { partOut: true } },
      { act: 'tool', tool: 'newfilter', tip: 'حط الفلتر الجديد مكانه', ok: 'الفلتر الجديد راكب', vis: { partOut: false, fresh: true } },
      { act: 'tool', tool: 'hand', tip: 'رجّع الغطا واضغطه', ok: 'الغطا رجع', vis: { coverOn: true } },
      { act: 'tap', tool: 'start', tip: 'دوّر وافتح البنزين', ok: 'السحب رجع طبيعي والموتور مش بيتخنق' }
    ]
  },
  chain: {
    part: 'السلسلة',
    tools: [{ id: 'hand', label: 'إيد' }, { id: 'wrench', label: 'إنجليزي' }, { id: 'wrench16', label: 'مفتاح ١٦' }, { id: 'plier', label: 'بنسة' }, { id: 'grease', label: 'شحم' }],
    steps: [
      { act: 'tool', tool: 'hand', tip: 'اتأكد من رخاوة السلسلة بإيدك', ok: 'رخاوة أكتر من ٣ سم — محتاجة شد', vis: { loose: true } },
      { act: 'turn', tool: 'wrench', need: 3, tip: 'فك صامولة العجل الخلفي بالإنجليزي', ok: 'الصامولة اتفكت', vis: { nutLoose: true } },
      { act: 'turn', tool: 'wrench', need: 2, tip: 'اربط شداد السلسلة لحد الرخاوة الصح', ok: 'الرخاوة بقت ٢ سم', vis: { tight: true, loose: false } },
      { act: 'tool', tool: 'grease', tip: 'شحّم السلسلة وهي بتلف', ok: 'السلسلة اتشحمت', vis: { grease: true } },
      { act: 'turn', tool: 'wrench', need: 2, dir: -1, tip: 'اقفل صامولة العجل تاني', ok: 'الصامولة اتقفلت' },
      { act: 'tap', tool: 'start', tip: 'امشي بالعجل وشوف الصوت', ok: 'الطقطقة راحت' }
    ]
  },
  brake: {
    part: 'الفرامل',
    tools: [{ id: 'hand', label: 'إيد' }, { id: 'wrench', label: 'إنجليزي' }, { id: 'wrench16', label: 'مفتاح ١٦' }, { id: 'plier', label: 'بنسة' }, { id: 'newpads', label: 'تيل جديد' }],
    steps: [
      { act: 'turn', tool: 'wrench', need: 2, tip: 'فك مسماري الكاليبر', ok: 'الكاليبر اتفك', vis: { coverOn: false } },
      { act: 'tool', tool: 'hand', tip: 'اسحب التيل القديم', ok: 'التيل بقى حديد على حديد', vis: { partOut: true } },
      { act: 'tool', tool: 'newpads', tip: 'ركّب التيل الجديد في الكاليبر', ok: 'التيل الجديد راكب', vis: { partOut: false, fresh: true } },
      { act: 'tool', tool: 'hand', tip: 'رجّع الكاليبر مكانه', ok: 'الكاليبر رجع', vis: { coverOn: true } },
      { act: 'tap', tool: 'start', tip: 'اضغط الفرامل وامشي شوية', ok: 'الفرامل بقت ماسكة من أول لمسة' }
    ]
  },
  oil: {
    part: 'صامولة الزيت',
    tools: [{ id: 'hand', label: 'إيد' }, { id: 'wrench16', label: 'مفتاح ١٦' }, { id: 'wrench', label: 'إنجليزي' }, { id: 'plier', label: 'بنسة' }, { id: 'newoil', label: 'زيت جديد' }],
    steps: [
      { act: 'tool', tool: 'hand', tip: 'افتح غطا الزيت وشوف المقاس', ok: 'الزيت تحت العلامة — ناقص', vis: { capOn: false } },
      { act: 'turn', tool: 'wrench16', need: 2, tip: 'فك صامولة التصريف بالمفتاح', ok: 'الزيت القديم بينزل', vis: { drained: true } },
      { act: 'turn', tool: 'wrench16', need: 2, dir: -1, tip: 'اقفل صامولة التصريف', ok: 'الصامولة اتقفلت', vis: { boltBack: true } },
      { act: 'tool', tool: 'newoil', tip: 'حط زيت جديد للمقاس', ok: 'الزيت اتملى للمقاس', vis: { filled: true, capOn: true } },
      { act: 'tap', tool: 'start', tip: 'دوّر دقيقة وشوف المقاس', ok: 'الموتور هدي وصوته بقى طبيعي' }
    ]
  }
};

class Workshop {
  constructor() {
    this.job = 'spark';
    this.def = WS_JOBS.spark;
    this.tools = WS_JOBS.spark.tools;
    this.steps = WS_JOBS.spark.steps;
    this.i = 0;
    this.drag = null;
    this.turn = null;
    this.msg = '';
    this.msgUntil = 0;
    this.done = false;
    this.t = 0;
    this.anim = this.blankAnim();
    this.target = { x: 0, y: 0 };
    this.zones = {};
    this.onExit = null;
  }

  blankAnim() { return { rot: 0, capOn: true, partOut: false, fresh: false, coverOn: true, loose: false, nutLoose: false, tight: false, grease: false, drained: false, boltBack: false, filled: false }; }

  open(jobId) {
    this.job = WS_JOBS[jobId] ? jobId : 'spark';
    this.def = WS_JOBS[this.job];
    this.tools = this.def.tools;
    this.steps = this.def.steps;
    this.i = 0; this.drag = null; this.turn = null; this.done = false;
    this.anim = this.blankAnim();
    this.msg = ''; this.msgUntil = 0;
    this.push3d();
  }

  push3d() {
    try { if (window.S3D && S3D.benchSet) S3D.benchSet(this.job, this.anim); } catch (e) { /* المشهد لسه بيتبني */ }
  }

  step() { return this.steps[Math.min(this.i, this.steps.length - 1)]; }

  say(m, ms) { this.msg = m; this.msgUntil = performance.now() + (ms || 2200); }

  applyStep(s) {
    if (s.vis) Object.assign(this.anim, s.vis);
    this.push3d();
  }

  advance() {
    const s = this.step();
    this.applyStep(s);
    if (s.ok) this.say(s.ok);
    this.i++;
    if (this.i >= this.steps.length) { this.done = true; this.say('العطل اتحل! الموتور بقى تمام.', 4000); }
  }

  layout(w, h) {
    const cw = Math.min(w * 0.185, 86);
    const gap = Math.min(w * 0.022, 12);
    const total = this.tools.length * cw + (this.tools.length - 1) * gap;
    let x = (w - total) / 2;
    const y = h - Math.max(92, h * 0.105);
    const z = { tools: [] };
    for (const t of this.tools) { z.tools.push({ id: t.id, label: t.label, x, y, w: cw, h: cw * 0.92 }); x += cw + gap; }
    z.cancel = { x: 12, y: h * 0.075, w: 104, h: 44 };
    z.back = { x: 12, y: h * 0.035, w: 48, h: 44 };
    z.start = { x: w - cw - 12, y: h - Math.max(92, h * 0.105) - cw * 0.92 - 14, w: cw, h: cw * 0.92 };
    this.zones = z;
    return z;
  }

  onDown(x, y, id, w, h) {
    const z = this.layout(w, h);
    if (inRect(z.back, x, y)) { this.exit(); return true; }
    if ((this.drag || this.turn) && inRect(z.cancel, x, y)) { this.release(); this.say('سيبت الأداة.'); return true; }
    if (this.done) { this.exit(); return true; }

    // مارش
    const s = this.step();
    if (s.act === 'tap' && inRect(z.start, x, y)) {
      this.anim.lift = 0; this.push3d();
      this.advance();
      return true;
    }

    // أدوات الصندوق
    for (const t of z.tools) {
      if (inRect(t, x, y)) {
        if (s.act === 'tap') return true;
        this.drag = { tool: t.id, x, y, id };
        this.turn = null;
        return true;
      }
    }
    return true;
  }

  onMove(x, y, id, w, h) {
    if (this.drag && this.drag.id === id) { this.drag.x = x; this.drag.y = y; return true; }
    if (this.turn && this.turn.id === id) {
      const a = Math.atan2(y - this.target.y, x - this.target.x);
      let d = a - this.turn.last;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.turn.last = a;
      const s = this.step();
      const dir = s.dir === -1 ? -1 : 1;
      if (d * dir > 0) this.turn.acc += d * dir;
      else this.turn.acc = Math.max(0, this.turn.acc - Math.abs(d) * 0.4);
      this.anim.rot = this.turn.acc * 0.9;
      const need = s.need || 3;
      if (this.turn.acc >= Math.PI * 2 * need) {
        this.turn = null;
        this.anim.rot = 0;
        this.advance();
      }
      this.push3d();
      return true;
    }
    return false;
  }

  onUp(x, y, id, w, h) {
    if (!this.drag || this.drag.id !== id) return false;
    const s = this.step();
    const dx = x - this.target.x, dy = y - this.target.y;
    const near = Math.sqrt(dx * dx + dy * dy) < Math.max(70, w * 0.17);
    const tool = this.drag.tool;
    this.drag = null;

    if (!near) { return true; }

    if (s.act === 'tap') return true;

    if (tool !== s.tool) {
      const want = (this.tools.find(t => t.id === s.tool) || {}).label || 'أداة تانية';
      this.say('الأداة دي مش على المقاس — محتاج ' + (s.tool === 'hand' ? 'إيدك' : want));
      return true;
    }

    if (s.act === 'turn') {
      const a0 = Math.atan2(y - this.target.y, x - this.target.x);
      this.turn = { tool, acc: 0, last: a0, id, need: s.need || 3 };
      this.say('ماسك صح — لُف صباعك في دايرة حوالين الصامولة');
      return true;
    }

    this.advance();
    return true;
  }

  release() { this.drag = null; this.turn = null; this.anim.rot = 0; this.push3d(); }

  exit() { this.release(); if (this.onExit) this.onExit(); }

  update(dt, w, h) {
    this.t += dt;
    const p = window.S3D && S3D.benchProject ? S3D.benchProject(w, h) : { x: w / 2, y: h * 0.42 };
    this.target = p;
  }

  draw(ctx, w, h, dt) {
    this.update(dt || 0.016, w, h);
    const z = this.layout(w, h);
    const now = performance.now();

    if (window.__wdbg && window.S3D && S3D.benchInfo) text(ctx, S3D.benchInfo(), w * 0.5, h * 0.20, 10, '#fff', 'center', true);

    // تعتيم خفيف تحت
    const g = ctx.createLinearGradient(0, h * 0.62, 0, h);
    g.addColorStop(0, 'rgba(5,7,10,0)');
    g.addColorStop(1, 'rgba(5,7,10,0.92)');
    ctx.fillStyle = g; ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // شريط علوي
    ctx.fillStyle = 'rgba(6,9,13,0.82)';
    roundRect(ctx, 8, 8, w - 16, 62, 14); ctx.fill();
    text(ctx, '✕', z.back.x + z.back.w / 2, z.back.y + 30, 20, '#c8d2dd', 'center', true);
    const s = this.step();
    text(ctx, this.done ? 'خلصت العطل ✓' : ('خطوة ' + fmtNum(this.i + 1) + ' من ' + fmtNum(this.steps.length)), w - 20, 32, 12.5, '#8fa0b2');
    text(ctx, this.done ? 'الموتور بقى تمام' : s.tip, w - 20, 55, 15, '#f2f6fa', 'right', true);

    // هدف على البوجيه
    if (!this.done) {
      const pulse = 1 + Math.sin(this.t * 3.4) * 0.06;
      const r = Math.max(40, w * 0.10) * pulse;
      ctx.save();
      ctx.strokeStyle = (this.turn ? 'rgba(255,180,60,0.95)' : 'rgba(120,200,255,0.9)');
      ctx.lineWidth = 3;
      ctx.setLineDash(this.turn ? [] : [9, 7]);
      ctx.beginPath(); ctx.arc(this.target.x, this.target.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      {
        const lx = this.target.x, ly = this.target.y - r - 26;
        ctx.save();
        ctx.font = '600 12.5px system-ui, sans-serif';
        const tw = ctx.measureText(this.def.part).width + 18;
        ctx.fillStyle = 'rgba(8,12,18,0.82)';
        roundRect(ctx, lx - tw / 2, ly - 15, tw, 22, 11); ctx.fill();
        ctx.strokeStyle = 'rgba(120,200,255,0.45)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
        text(ctx, this.def.part, lx, ly, 12.5, '#e6eff8', 'center', true);
        if (this.anim && this.anim.partOut) {
          // ظل ناعم تحت القطعة + أيقونة إيد بسيطة
          ctx.save();
          const g2 = ctx.createRadialGradient(this.target.x, this.target.y + r * 0.55, 2, this.target.x, this.target.y + r * 0.55, r * 0.95);
          g2.addColorStop(0, 'rgba(0,0,0,0.45)');
          g2.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g2;
          ctx.beginPath(); ctx.ellipse(this.target.x, this.target.y + r * 0.62, r * 0.85, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(232,240,248,0.9)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
          const hx = this.target.x + r + 26, hy = this.target.y - 4;
          ctx.beginPath();
          ctx.moveTo(hx - 9, hy + 10); ctx.lineTo(hx - 9, hy - 4);
          ctx.moveTo(hx - 3, hy + 10); ctx.lineTo(hx - 3, hy - 8);
          ctx.moveTo(hx + 3, hy + 10); ctx.lineTo(hx + 3, hy - 5);
          ctx.moveTo(hx + 9, hy + 10); ctx.lineTo(hx + 9, hy + 1);
          ctx.moveTo(hx - 12, hy + 10); ctx.quadraticCurveTo(hx, hy + 22, hx + 12, hy + 10);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.strokeStyle = 'rgba(120,200,255,0.35)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(lx, ly + 9); ctx.lineTo(this.target.x, this.target.y - r - 2); ctx.stroke();
        ctx.restore();
      }
      if (this.turn) {
        const need = s.need || 3;
        const frac = clamp(this.turn.acc / (Math.PI * 2 * need), 0, 1);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,190,70,0.95)';
        ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(this.target.x, this.target.y, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
        ctx.restore();
        text(ctx, 'لفّة ' + fmtNum(Math.min(need, Math.floor(this.turn.acc / (Math.PI * 2)))) + '/' + fmtNum(need), this.target.x, this.target.y - r - 12, 13, '#ffd08a', 'center', true);
      }
    }

    // صندوق العدة
    for (const t of z.tools) {
      const held = this.drag && this.drag.tool === t.id;
      ctx.fillStyle = held ? 'rgba(255,190,70,0.22)' : 'rgba(16,22,30,0.92)';
      roundRect(ctx, t.x, t.y, t.w, t.h, 14); ctx.fill();
      ctx.strokeStyle = held ? 'rgba(255,190,70,0.95)' : 'rgba(90,108,126,0.7)';
      ctx.lineWidth = 2; roundRect(ctx, t.x, t.y, t.w, t.h, 14); ctx.stroke();
      drawToolIcon(ctx, t.id, t.x + t.w / 2, t.y + t.h * 0.40, t.w * 0.40);
      text(ctx, t.label, t.x + t.w / 2, t.y + t.h - 9, 11, '#cfdae6', 'center', true);
    }

    // مارش
    if (s.act === 'tap' && !this.done) {
      const r = z.start;
      ctx.fillStyle = 'rgba(210,60,40,0.95)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 14); ctx.fill();
      text(ctx, 'مارش', r.x + r.w / 2, r.y + r.h * 0.62, 14, '#fff', 'center', true);
    }

    // زرار سيب الأداة
    if (this.drag || this.turn) {
      const c = z.cancel;
      ctx.fillStyle = 'rgba(20,26,34,0.95)';
      roundRect(ctx, c.x, c.y, c.w, c.h, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,90,0.8)'; ctx.lineWidth = 2;
      roundRect(ctx, c.x, c.y, c.w, c.h, 12); ctx.stroke();
      text(ctx, 'سيب الأداة', c.x + c.w / 2, c.y + 30, 13, '#ffb9a4', 'center', true);
    }

    // الأداة في إيد الصباع
    if (this.drag) {
      ctx.save();
      ctx.globalAlpha = 0.95;
      drawToolIcon(ctx, this.drag.tool, this.drag.x, this.drag.y, 30);
      ctx.restore();
    }

    // رسالة
    if (this.msg && now < this.msgUntil) {
      ctx.fillStyle = 'rgba(10,14,20,0.92)';
      const tw = Math.min(w - 40, measure(ctx, this.msg, 14) + 34);
      roundRect(ctx, (w - tw) / 2, h * 0.205, tw, 44, 12); ctx.fill();
      text(ctx, this.msg, w / 2, h * 0.205 + 28, 14, '#ffe0a8', 'center', true);
    }
  }
}

function drawToolIcon(ctx, id, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  if (id === 'hand') {
    ctx.fillStyle = '#e9c9a8';
    roundRect(ctx, -s * 0.34, -s * 0.55, s * 0.68, s * 0.95, s * 0.28); ctx.fill();
    ctx.fillStyle = '#d9b492';
    roundRect(ctx, -s * 0.34, -s * 0.05, s * 0.68, s * 0.16, s * 0.08); ctx.fill();
  } else if (id === 'wrench16') {
    ctx.strokeStyle = '#c9d3dd'; ctx.lineWidth = s * 0.22;
    ctx.beginPath(); ctx.moveTo(-s * 0.42, s * 0.42); ctx.lineTo(s * 0.30, -s * 0.30); ctx.stroke();
    ctx.strokeStyle = '#9fb0c0'; ctx.lineWidth = s * 0.20;
    ctx.beginPath(); ctx.arc(s * 0.36, -s * 0.36, s * 0.20, 0, Math.PI * 2); ctx.stroke();
  } else if (id === 'wrench') {
    ctx.strokeStyle = '#b8c2cc'; ctx.lineWidth = s * 0.16;
    ctx.beginPath(); ctx.moveTo(-s * 0.44, s * 0.40); ctx.lineTo(s * 0.20, -s * 0.24); ctx.stroke();
    ctx.fillStyle = '#b8c2cc';
    ctx.beginPath(); ctx.arc(s * 0.30, -s * 0.34, s * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'plier') {
    ctx.strokeStyle = '#e0705a'; ctx.lineWidth = s * 0.14;
    ctx.beginPath(); ctx.moveTo(-s * 0.36, s * 0.42); ctx.lineTo(s * 0.10, -s * 0.10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.36, s * 0.42); ctx.lineTo(s * 0.10, -s * 0.10); ctx.stroke();
    ctx.strokeStyle = '#cfd8e2'; ctx.lineWidth = s * 0.10;
    ctx.beginPath(); ctx.moveTo(s * 0.10, -s * 0.10); ctx.lineTo(s * 0.34, -s * 0.40); ctx.stroke();
  } else if (id === 'newplug') {
    ctx.fillStyle = '#cfd6de';
    roundRect(ctx, -s * 0.16, -s * 0.30, s * 0.32, s * 0.30, s * 0.05); ctx.fill();
    ctx.fillStyle = '#f3eee2';
    roundRect(ctx, -s * 0.12, -s * 0.05, s * 0.24, s * 0.42, s * 0.08); ctx.fill();
    ctx.fillStyle = '#aeb6bf';
    roundRect(ctx, -s * 0.06, s * 0.34, s * 0.12, s * 0.14, s * 0.03); ctx.fill();
  } else if (id === 'screwdriver') {
    ctx.strokeStyle = '#c9d3dd'; ctx.lineWidth = s * 0.13;
    ctx.beginPath(); ctx.moveTo(-s * 0.30, s * 0.40); ctx.lineTo(s * 0.22, -s * 0.20); ctx.stroke();
    ctx.strokeStyle = '#e0b060'; ctx.lineWidth = s * 0.30;
    ctx.beginPath(); ctx.moveTo(-s * 0.44, s * 0.34); ctx.lineTo(-s * 0.18, s * 0.10); ctx.stroke();
  } else if (id === 'newfilter') {
    ctx.fillStyle = '#e8e2d2';
    roundRect(ctx, -s * 0.40, -s * 0.30, s * 0.80, s * 0.56, s * 0.06); ctx.fill();
    ctx.strokeStyle = '#b9b0a0'; ctx.lineWidth = s * 0.05;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-s * 0.34, k * s * 0.11); ctx.lineTo(s * 0.34, k * s * 0.11); ctx.stroke(); }
    ctx.fillStyle = '#2a2f36';
    roundRect(ctx, -s * 0.42, s * 0.28, s * 0.84, s * 0.12, s * 0.05); ctx.fill();
  } else if (id === 'grease') {
    ctx.fillStyle = '#d0a040';
    roundRect(ctx, -s * 0.24, -s * 0.10, s * 0.48, s * 0.50, s * 0.08); ctx.fill();
    ctx.fillStyle = '#8a6a1e';
    roundRect(ctx, -s * 0.10, -s * 0.34, s * 0.20, s * 0.26, s * 0.05); ctx.fill();
    ctx.strokeStyle = '#c9d3dd'; ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.moveTo(-s * 0.02, -s * 0.34); ctx.lineTo(-s * 0.02, -s * 0.46); ctx.stroke();
  } else if (id === 'newpads') {
    ctx.fillStyle = '#c8b070';
    roundRect(ctx, -s * 0.34, -s * 0.22, s * 0.30, s * 0.44, s * 0.06); ctx.fill();
    roundRect(ctx, s * 0.04, -s * 0.22, s * 0.30, s * 0.44, s * 0.06); ctx.fill();
    ctx.fillStyle = '#5a4a3a';
    roundRect(ctx, -s * 0.30, -s * 0.16, s * 0.22, s * 0.32, s * 0.04); ctx.fill();
    roundRect(ctx, s * 0.08, -s * 0.16, s * 0.22, s * 0.32, s * 0.04); ctx.fill();
  } else if (id === 'newoil') {
    ctx.fillStyle = '#6b4a12';
    roundRect(ctx, -s * 0.22, -s * 0.18, s * 0.44, s * 0.58, s * 0.10); ctx.fill();
    ctx.fillStyle = '#d0b040';
    roundRect(ctx, -s * 0.09, -s * 0.34, s * 0.18, s * 0.18, s * 0.04); ctx.fill();
    ctx.strokeStyle = 'rgba(240,220,160,0.9)'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(-s * 0.10, s * 0.06); ctx.lineTo(s * 0.10, s * 0.06); ctx.stroke();
  } else if (id === 'start') {
    ctx.fillStyle = '#e04a30';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.44, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
