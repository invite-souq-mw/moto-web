'use strict';

// الورشة: شخّص العطل وصلّح بنفسك
class Garage {
  constructor() {
    this.jobs = [
      {
        id: 'spark', title: 'الموتور مش بيدور', sub: 'المارش بيلف والمكنة مش بتشتغل',
        intro: 'المارش بيلف كويس بس الموتور مش بيلقط، وفي رجّة. أول حاجة تتشيك عليها: البوجيه.',
        steps: [
          { text: 'فك كابل البوجيه من فوق', right: 'فك الكابل بالراحة', wrong: ['اسحب السلك نفسه', 'مفتاح إنجليزي على الكابل'] },
          { text: 'فك البوجيه بمفتاح البوجيه', right: 'مفتاح البوجيه مقاس ١٦', wrong: ['مفتاح إنجليزي', 'بنسة'] },
          { text: 'بص على البوجيه: مليان كربون ومبلول', right: 'ده سبب إن الشرارة مش بتيجي', wrong: ['اغسله بماية', 'سيبه زي ما هو'] },
          { text: 'نضّفه أو غيّره، ورجّع الخلوص ٠٫٧ مم', right: 'البوجيه الجديد جاهز', wrong: ['اقفل الخلوص خالص', 'اربطه بزاوية'] },
          { text: 'ركّب البوجيه والكابل ودوّر', right: 'الموتور لقط من أول مرة', wrong: [] }
        ]
      },
      {
        id: 'air', title: 'بيقطع وبيتخنق', sub: 'الموتور بيسحب وحش وبيفصل',
        intro: 'العربية بتسحب وحش وبتقطع مع البنزين. الفلتر مسدود ومش بيعدّي هوا.',
        steps: [
          { text: 'فك غطا علبة الفلتر (مسمارين)', right: 'الغطا اتفك', wrong: ['اكسر الغطا', 'فك الكربراتير'] },
          { text: 'اسحب الفلتر براحة', right: 'شوف الفلتر مليان تراب', wrong: ['اغسله بماية وسيبه مبلول'] },
          { text: 'نضّفه بالهوا أو غيّره بجديد', right: 'الفلتر بقى نضيف', wrong: ['سيبه تراب', 'حط زيت عليه'] },
          { text: 'ركّب الغطا كويس ودوّر', right: 'السحب رجع طبيعي', wrong: [] }
        ]
      },
      {
        id: 'chain', title: 'السلسلة بتطقطق', sub: 'صوت طقطقة مع المشي',
        intro: 'صوت طقطقة بيروح وييجي مع السرعة. السلسلة مرتخية ومحتاجة ظبط وشحم.',
        steps: [
          { text: 'شوف رخاوة السلسلة (٢ لـ ٣ سم)', right: 'مرتخية أكتر من اللازم', wrong: ['اسحبها بإيدك جامد'] },
          { text: 'فك صامولة العجلة الخلفية', right: 'الصامولة اتفكت', wrong: ['افك السلسلة بالسكين'] },
          { text: 'اربط الشداد لحد الرخاوة الصح', right: 'الرخاوة بقت ٢ سم', wrong: ['اشدها لآخرها'] },
          { text: 'شحّم السلسلة وزوّد صامولة العجلة', right: 'السلسلة اتشحمت والصامولة اتظبطت', wrong: [] }
        ]
      },
      {
        id: 'brake', title: 'الفرامل ضعيفة', sub: 'الفرامل مش بتمسك',
        intro: 'الفرامل بتبقى ضعيفة والدراع بينزل لآخره. التيل خالص.',
        steps: [
          { text: 'فك مسماري الكاليبر', right: 'الكاليبر اتفك', wrong: ['افك خرطوم الزيت'] },
          { text: 'اسحب التيل القديم', right: 'التيل بقى حديد على حديد', wrong: ['سيبه شوية كمان'] },
          { text: 'ركّب تيل جديد', right: 'التيل الجديد راكب', wrong: ['اركب تيل مستعمل'] },
          { text: 'ارجّع الكاليبر واضغط الفرامل لحد ما تتماسك', right: 'الفرامل بقت ماسكة', wrong: [] }
        ]
      },
      {
        id: 'oil', title: 'الزيت ناقص', sub: 'الموتور بيسخن وصوته عالي',
        intro: 'الموتور بيسخن بسرعة وصوته عالي. الزيت ناقص وقديم.',
        steps: [
          { text: 'افتح غطا الزيت وشوف المقاس', right: 'الزيت تحت العلامة', wrong: ['زوّد بماية'] },
          { text: 'فك صامولة التصريف وفرّغ الزيت القديم', right: 'الزيت نزل كله', wrong: ['فرّغ من فوق'] },
          { text: 'اقفل الصامولة وحط زيت جديد ٠٫٨ لتر', right: 'الزيت اتملى للمقاس', wrong: ['حط زيت زيادة'] },
          { text: 'دوّر دقيقة وشوف المقاس تاني', right: 'المقاس مظبوط والموتور هدي', wrong: [] }
        ]
      }
    ];
    this.activeJob = -1;
    this.step = 0;
    this.fixed = new Set();
    this.panelOpen = false;
    this.listScroll = 0;
    this.rowZones = [];
    this.panelZones = [];
    this.photoH = 0;
    this.onToast = null;
  }

  open(fixedSet) {
    this.fixed = new Set(fixedSet);
    this.activeJob = -1;
    this.step = 0;
    this.panelOpen = false;
    this.listScroll = 0;
  }

  draw(ctx, w, h, img, dp) {
    this.photoH = h * 0.50;
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, this.photoH, w, h - this.photoH);

    if (img) {
      const scale = Math.max(w / img.width, this.photoH / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      const dx = (w - dw) / 2, dy = this.photoH - dh;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, this.photoH); ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    }

    const g = ctx.createLinearGradient(0, this.photoH * 0.55, 0, this.photoH);
    g.addColorStop(0, 'rgba(6,8,11,0)');
    g.addColorStop(0.75, 'rgba(6,8,11,0.78)');
    g.addColorStop(1, '#0a0c10');
    ctx.fillStyle = g;
    ctx.fillRect(0, this.photoH * 0.55, w, this.photoH * 0.45);

    ctx.fillStyle = 'rgba(6,8,11,0.47)';
    ctx.fillRect(0, 0, w, dp(46));
    text(ctx, 'الورشة', w - dp(16), dp(30), dp(19), '#f2f6fa', 'right', true);
    text(ctx, fmtNum(this.fixed.size) + '/٥ اتصلّحوا', w * 0.5, dp(30), dp(13), '#aeb9c6', 'center');

    this.rowZones = [];
    const top = this.photoH + dp(8);
    const bottom = h - dp(56);
    const rowH = dp(60), gap = dp(7);
    const total = this.jobs.length * rowH + (this.jobs.length - 1) * gap;
    const maxScroll = max(0, total - (bottom - top));
    this.listScroll = clamp(this.listScroll, 0, maxScroll);

    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, w, bottom - top); ctx.clip();
    this.jobs.forEach((job, i) => {
      const yy = top + i * (rowH + gap) - this.listScroll;
      if (yy > bottom || yy + rowH < top) return;
      const done = this.fixed.has(job.id);
      ctx.fillStyle = done ? '#0d2a22' : '#141a22';
      roundRect(ctx, dp(14), yy, w - dp(28), rowH, dp(13)); ctx.fill();
      ctx.strokeStyle = done ? '#1e5c47' : '#232d3a';
      ctx.lineWidth = 1;
      roundRect(ctx, dp(14), yy, w - dp(28), rowH, dp(13)); ctx.stroke();
      text(ctx, (done ? '✓ ' : '') + job.title, w - dp(26), yy + dp(25), dp(14.5), done ? '#56dca8' : '#edf3fa', 'right', true);
      text(ctx, job.sub, w - dp(26), yy + dp(45), dp(11), '#93a0b0', 'right');
      text(ctx, done ? 'خلص' : 'ابدأ', dp(26), yy + dp(36), dp(13), done ? '#2e7f63' : '#ff8b45', 'left', true);
      this.rowZones.push({ x: dp(14), y: yy, w: w - dp(28), h: rowH, i });
    });
    ctx.restore();

    // رجوع
    ctx.fillStyle = 'rgba(18,23,30,0.82)';
    roundRect(ctx, dp(12), h - dp(46), dp(96), dp(34), dp(12)); ctx.fill();
    text(ctx, '‹ رجوع', dp(12) + dp(48), h - dp(46) + dp(22), dp(13), '#dce5ef', 'center', true);

    if (this.panelOpen) this.drawPanel(ctx, w, h, dp, img);
  }

  drawPanel(ctx, w, h, dp, img) {
    const job = this.jobs[this.activeJob];
    const done = this.fixed.has(job.id);
    ctx.fillStyle = '#07090c';
    ctx.fillRect(0, 0, w, h);
    if (img) {
      const ph = h * 0.60;
      const scale = Math.max(w / img.width, ph / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.drawImage(img, (w - dw) / 2, ph - dh, dw, dh);
      ctx.restore();
      const g2 = ctx.createLinearGradient(0, 0, 0, ph);
      g2.addColorStop(0, 'rgba(7,9,12,0.88)');
      g2.addColorStop(0.5, 'rgba(7,9,12,0.62)');
      g2.addColorStop(1, '#07090c');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, ph + 2);
    }

    this.panelZones = [];
    ctx.fillStyle = '#161c24';
    roundRect(ctx, dp(12), dp(12), dp(40), dp(40), dp(10)); ctx.fill();
    text(ctx, '✕', dp(32), dp(39), dp(16), '#b9c4d0', 'center', true);

    const x0 = w - dp(18);
    let y = dp(38);
    text(ctx, job.title + (done ? ' ✓' : ''), x0, y, dp(19), '#f2f6fa', 'right', true);
    y += dp(24);
    const intro = done ? 'العطل اتحل. المكنة بقت تمام.' : (this.step === 0 ? job.intro : 'كمّل الخطوات بالترتيب.');
    y = wrapText(ctx, intro, x0, y, w - dp(36), dp(12.5), '#9aa6b4', dp(18));
    y += dp(8);

    const stepsTop = y;
    const stepsBottom = h - dp(186);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, stepsTop - dp(14), w, stepsBottom - stepsTop + dp(14)); ctx.clip();
    job.steps.forEach((st, i) => {
      const ok = done || i < this.step;
      const cur = !done && i === this.step;
      ctx.fillStyle = ok ? '#123027' : (cur ? '#ff7a2f' : '#151b23');
      ctx.beginPath(); ctx.arc(x0 - dp(8), y - dp(4), dp(9), 0, Math.PI * 2); ctx.fill();
      text(ctx, ok ? '✓' : fmtNum(i + 1), x0 - dp(8), y + dp(3), dp(10), ok ? '#56dca8' : (cur ? '#1a0d04' : '#8d99a8'), 'center', true);
      const col = ok ? '#56dca8' : (cur ? '#e9f1f9' : '#8d99a8');
      y = wrapText(ctx, st.text, x0 - dp(24), y, w - dp(36) - dp(24), dp(12.5), col, dp(18));
      y += dp(7);
    });
    ctx.restore();

    const backY = h - dp(16) - dp(40);
    const btn = (label, x, yy, bw, bh, primary, act) => {
      ctx.fillStyle = primary ? '#ff7a2f' : '#1d2530';
      roundRect(ctx, x, yy, bw, bh, dp(14)); ctx.fill();
      ctx.strokeStyle = primary ? '#ff9557' : '#2b3542';
      ctx.lineWidth = 1;
      roundRect(ctx, x, yy, bw, bh, dp(14)); ctx.stroke();
      text(ctx, label, x + bw / 2, yy + bh / 2 + dp(5), dp(14), primary ? '#1a0d04' : '#eef2f7', 'center', true);
      this.panelZones.push({ x, y: yy, w: bw, h: bh, act });
    };

    if (done) {
      btn('تمام، شكرًا', dp(16), backY - dp(56), w - dp(32), dp(48), true, -1);
      return;
    }
    const cur = job.steps[this.step];
    const isLast = this.step === job.steps.length - 1;
    const primY = (!isLast && cur.wrong.length) ? backY - dp(104) : backY - dp(56);
    btn(cur.right, dp(16), primY, w - dp(32), dp(48), true, 0);
    if (!isLast && cur.wrong.length) {
      const bw = (w - dp(32) - dp(8)) / 2;
      const wy = primY + dp(56);
      cur.wrong.forEach((wr, i) => {
        const bx = i === 0 ? dp(16) + bw + dp(8) : dp(16);
        btn(wr, bx, wy, bw, dp(44), false, i + 1);
      });
    }
    btn('رجوع للأعطال', dp(16), backY, w - dp(32), dp(40), false, -1);
  }

  onTouch(x, y, w, h, dp) {
    if (this.panelOpen) {
      for (const z of this.panelZones) {
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          if (z.act === -1) { this.panelOpen = false; this.activeJob = -1; return true; }
          if (z.act > 0) { if (this.onToast) this.onToast('مش الأداة الصح — جرّب حاجة تانية', 1, 1800); return true; }
          const job = this.jobs[this.activeJob];
          if (this.step >= job.steps.length - 1) {
            this.fixed.add(job.id);
            if (this.onToast) this.onToast('العطل اتحل ✓', 2, 2400);
            this.step = job.steps.length;
            if (this.onFixed) this.onFixed();
          } else this.step++;
          return true;
        }
      }
      if (x < dp(64) && y < dp(64)) { this.panelOpen = false; this.activeJob = -1; return true; }
      return true;
    }
    for (const z of this.rowZones) {
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        this.activeJob = z.i; this.step = 0; this.panelOpen = true; return true;
      }
    }
    if (y > h - dp(56) && x < dp(120)) return false;
    return true;
  }

  onScroll(dy, w, h, dp) {
    if (this.panelOpen) return;
    this.listScroll -= dy;
    const rowH = dp(60), gap = dp(7);
    const total = this.jobs.length * rowH + (this.jobs.length - 1) * gap;
    const avail = (h - dp(56)) - (this.photoH + dp(8));
    this.listScroll = clamp(this.listScroll, 0, max(0, total - avail));
  }

  openJobById(id) {
    const i = this.jobs.findIndex(j => j.id === id);
    if (i >= 0) { this.activeJob = i; this.step = 0; this.panelOpen = true; }
  }
}
