'use strict';

// ================== الحالة ==================
const SCREEN = { HOME: 0, LESSONS: 1, RIDE: 2, GARAGE: 3, HELP: 4, WORK: 5 };

const LESSONS = [
  {
    title: 'التدوير', sub: 'شغّل الموتور من الأول',
    goal: 'اسحب الدبرياج بإيدك الشمال، اتأكد إن الغيار على N، ودوس مارش.',
    hint: 'الدبرياج شمال · المارش في النص تحت',
    setup: (b) => { b.reset(); b.gear = 0; b.engineOn = false; },
    win: (b, g) => b.engineOn ? 'شغّلت الموتور. سيب المارش.' : null
  },
  {
    title: 'الطلعة', sub: 'طلّع بالراحة من غير ما يبطل',
    goal: 'إنت على الأول والموتور شغال. ارفع البنزين شويّة، وسيب الدبرياج بالراحة… بالراحة أوي.',
    hint: 'لو سِبت الدبرياج مرة واحدة → الموتور هيبطل',
    setup: (b) => { b.reset(); b.engineOn = true; b.rpm = 1450; b.gear = 1; },
    win: (b, g) => {
      if (b.speed > 2.4) g.lessonHold += 0.016; else g.lessonHold = 0;
      return g.lessonHold > 1.2 ? 'طلّعت بالراحة. تمام.' : null;
    }
  },
  {
    title: 'المشي', sub: 'امشي مستقيم وثبّت سرعتك',
    goal: 'ثبّت السرعة بين ١٥ و٢٥ كم/س لمدة ٦ ثواني من غير ما تبطل.',
    hint: 'البنزين بإيدك اليمين · ارفع شويّة وسيبه',
    setup: (b) => { b.reset(); b.engineOn = true; b.rpm = 3000; b.gear = 2; b.speed = 4.6; },
    win: (b, g) => {
      const k = b.kmh();
      if (k >= 14 && k <= 26) g.lessonHold += 0.016; else g.lessonHold = max(0, g.lessonHold - 0.008);
      return g.lessonHold > 6 ? 'ثبّت السرعة ٦ ثواني. حلو.' : null;
    }
  },
  {
    title: 'الغيارات', sub: 'بدّل للتاني والتالت',
    goal: 'اسحب دبرياج، بدّل للتاني، وبعدها للتالت — من غير ما الموتور يعضّ أو يبطل.',
    hint: 'دبرياج ← بدّل ▲ ← سيب الدبرياج بالراحة',
    setup: (b) => { b.reset(); b.engineOn = true; b.rpm = 4200; b.gear = 1; b.speed = 6.5; },
    win: (b) => (b.gear >= 3 && b.kmh() > 20) ? 'وصلت للتالت. كده التبديل صح.' : null
  },
  {
    title: 'الوقوف', sub: 'قف والموتور شغال',
    goal: 'اسحب دبرياج، افرمل لحد ما تقف، وبعدين حطّه على N. الموتور لازم يفضل شغال.',
    hint: 'اسحب الدبرياج قبل ما تقف · الفرامل رافعة يمين',
    setup: (b) => { b.reset(); b.engineOn = true; b.rpm = 5200; b.gear = 2; b.speed = 8.3; },
    win: (b) => (b.speed < 0.25 && b.engineOn && b.gear === 0) ? 'وقفت صح والموتور شغال.' : null
  }
];

const game = {
  screen: SCREEN.HOME,
  mode: 0,
  lessonIndex: 0,
  lessonHold: 0,
  lessonDone: false,
  unlocked: 0,
  fixed: new Set(),
  clutch: 0, throttle: 0, brake: 0, brakeTarget: 0, lean: 0,
  steerT: 0, steerS: 0, steerAnchor: 0, steerX: 0, slideT: 0, shake: 0,
  pointers: {},
  toast: '', toastUntil: 0, toastKind: 0,
  paused: false,
  speedoSmooth: 0,
  doneOpen: false,
  lastT: 0,
  imgs: {},
  zones: {},
  scrollY: 0,
  started: false
};

let canvas, ctx, W = 0, H = 0, DPR = 1;
let S3D = null;
let world, cockpit, garage, bike, sound, workshop;
let roadCanvas, roadCtx, roadImg, roadW = 0, roadH = 0;
const dp = (v) => v;   // ١dp = ١px في المتصفح

// هامش أعلى الشاشة على آيفون (النوتش/شريط الحالة)
let safeTop = 0;
function measureSafeTop() {
  let el = document.getElementById('safeprobe');
  if (!el) {
    el = document.createElement('div');
    el.id = 'safeprobe';
    el.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:0;padding-top:env(safe-area-inset-top);pointer-events:none;';
    document.body.appendChild(el);
  }
  safeTop = el.getBoundingClientRect().height || 0;
  const forced = parseFloat(new URLSearchParams(location.search).get('safetop') || '0');
  if (forced) safeTop = forced;
}

// ================== التخزين ==================
function loadProgress() {
  try {
    const raw = localStorage.getItem('moto.progress');
    if (raw) {
      const p = JSON.parse(raw);
      game.unlocked = p.unlocked || 0;
      game.fixed = new Set(p.fixed || []);
    }
  } catch (e) { }
}
function saveProgress() {
  try {
    localStorage.setItem('moto.progress', JSON.stringify({ unlocked: game.unlocked, fixed: [...game.fixed] }));
  } catch (e) { }
}

// ================== التحميل ==================
function loadImage(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

async function boot() {
  canvas = document.getElementById('c');
  ctx = canvas.getContext('2d', { alpha: true });
  resize();
  try {
    S3D = await import('./scene3d.js');
    window.S3D = S3D;
    const ok = await S3D.init(document.getElementById('gl'));
    if (!ok) S3D = null;
  } catch (e) { console.warn('3d', e); S3D = null; const pe=document.getElementById('err'); pe.style.display='block'; pe.textContent += '3D: ' + (e && e.message || e) + '\n'; }
  measureSafeTop();
  window.addEventListener('resize', () => { measureSafeTop(); resize(); });
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));

  const [cockpitImg, backdrop, asphalt, garageImg, menu, b1, b2, b3, b4] = await Promise.all([
    loadImage('assets/cockpit.png'), loadImage('assets/backdrop.jpg'), loadImage('assets/asphalt.jpg'),
    loadImage('assets/garage.jpg'), loadImage('assets/menu.jpg'),
    loadImage('assets/bld1.jpg'), loadImage('assets/bld2.jpg'), loadImage('assets/bld3.jpg'), loadImage('assets/bld4.jpg')
  ]);
  game.imgs = { cockpit: cockpitImg, backdrop, asphalt, garage: garageImg, menu, bld: [b1, b2, b3, b4].filter(Boolean) };

  world = new World();
  if (asphalt) world.loadTexture(asphalt);
  cockpit = new Cockpit();
  cockpit.setAssets({ cockpit: cockpitImg, backdrop, bld: game.imgs.bld });
  workshop = new Workshop();
  workshop.onExit = () => { game.screen = SCREEN.GARAGE; };
  garage = new Garage();
  garage.onJobOpen = (id) => {
    if (id === 'spark') { workshop.open(id); game.screen = SCREEN.WORK; return true; }
    garage.activeJob = garage.jobs.findIndex(j => j.id === id);
    garage.step = 0; garage.panelOpen = true; return true;
  };
  garage.onToast = (m, k, ms) => toast(m, k, ms);
  garage.onFixed = () => { game.fixed = garage.fixed; saveProgress(); };
  bike = new Bike();
  sound = new Sound();
  sound.init('assets/engine.ogg');

  loadProgress();
  bindInput();
  applyDebugParams();
  requestAnimationFrame(loop);
}

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  roadW = Math.max(1, Math.round(W * 0.78));
  roadH = Math.max(1, Math.round(H * 0.78));
  roadCanvas = document.createElement('canvas');
  roadCanvas.width = roadW; roadCanvas.height = roadH;
  roadCtx = roadCanvas.getContext('2d');
  roadImg = roadCtx.createImageData(roadW, roadH);
  if (S3D) S3D.resize(W, H);
}

// ================== أدوات ==================
function toast(msg, kind, ms) {
  game.toast = msg; game.toastKind = kind; game.toastUntil = performance.now() + ms;
}

function card(x, y, w, h, r, fill, stroke) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; roundRect(ctx, x, y, w, h, r); ctx.stroke(); }
}

// ================== الشاشات ==================
function drawMenuBg(scrim) {
  const img = game.imgs.menu;
  if (!img) { ctx.fillStyle = '#080a0d'; ctx.fillRect(0, 0, W, H); return; }
  const sc = Math.max(W / img.width, H / img.height);
  const dw = img.width * sc, dh = img.height * sc;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.fillStyle = `rgba(6,9,13,${scrim / 255})`;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(6,9,13,0.24)');
  g.addColorStop(0.45, 'rgba(6,9,13,0.59)');
  g.addColorStop(1, 'rgba(6,9,13,0.84)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawHome() {
  drawMenuBg(110);
  text(ctx, 'أسطى المكن', W - dp(18), H * 0.13, dp(30), '#eef2f7', 'right', true);
  text(ctx, 'موتوسيكل ١٢٥ — سواقة وورشة', W - dp(18), H * 0.13 + dp(24), dp(14), '#8d99a8');

  const cx = dp(16), cw = W - cx * 2;
  let y = H * 0.255;
  game.zones.home = [];

  // الزرار الكبير: اطلع اسوق (الطريق الحر) — أول وأكبر حاجة
  const bigH = dp(108);
  card(cx, y, cw, bigH, dp(22), '#153540', '#3d8f9b');
  ctx.fillStyle = 'rgba(61,143,155,0.22)';
  roundRect(ctx, cx + cw - dp(74), y + bigH / 2 - dp(26), dp(52), dp(52), dp(16)); ctx.fill();
  ctx.fillStyle = '#5fd6c4';
  ctx.beginPath();
  ctx.moveTo(cx + cw - dp(56), y + bigH / 2 - dp(12));
  ctx.lineTo(cx + cw - dp(56), y + bigH / 2 + dp(12));
  ctx.lineTo(cx + cw - dp(34), y + bigH / 2);
  ctx.closePath(); ctx.fill();
  text(ctx, 'اطلع اسوق', cx + cw - dp(88), y + dp(44), dp(25), '#ffffff', 'right', true);
  text(ctx, 'الطريق الحر — من غير تمارين ولا أهداف', cx + cw - dp(88), y + dp(74), dp(13.5), '#9fc4c9', 'right');
  game.zones.home.push({ x: cx, y, w: cw, h: bigH, i: 0 });
  y += bigH + dp(14);

  const ch = dp(84);
  const items = [
    ['التمرين', game.unlocked >= LESSONS.length ? 'خلصت كل التمارين ✓'
      : (game.unlocked <= 0 ? '٥ تمارين — ابدأ من الأول'
        : 'فاضل ' + fmtNum(max(0, LESSONS.length - game.unlocked)) + ' من ٥ تمارين')],
    ['الورشة', 'شخّص العطل وصلّح بنفسك']
  ];
  items.forEach(([t, s], k) => {
    const i = k + 1;
    card(cx, y, cw, ch, dp(18), '#161d26', '#232b36');
    text(ctx, t, W - cx - dp(18), y + dp(36), dp(19), '#eef2f7', 'right', true);
    text(ctx, s, W - cx - dp(18), y + dp(60), dp(13), '#8d99a8');
    game.zones.home.push({ x: cx, y, w: cw, h: ch, i });
    y += ch + dp(12);
  });
  text(ctx, 'إزاي ألعب؟', W * 0.5, H * 0.93, dp(14), '#7f8b9b', 'center');
  game.zones.home.push({ x: W * 0.3, y: H * 0.90, w: W * 0.4, h: H * 0.06, i: 3 });
}

function drawLessons() {
  drawMenuBg(165);
  text(ctx, '‹ رجوع', dp(14), H * 0.075, dp(15), '#8d99a8', 'left');
  game.zones.lessonsBack = { x: dp(6), y: H * 0.045, w: dp(90), h: H * 0.045 };
  text(ctx, 'التمرين', W * 0.5, H * 0.075, dp(19), '#eef2f7', 'center', true);

  game.zones.lessons = [];
  const cx = dp(14), cw = W - cx * 2, ch = dp(72);
  let y = H * 0.11;
  LESSONS.forEach((l, i) => {
    const locked = i > game.unlocked;
    const done = i < game.unlocked;
    card(cx, y, cw, ch, dp(16), done ? '#0e1a17' : '#11161d', done ? '#1d4a3a' : '#1f2731');
    ctx.fillStyle = done ? '#123027' : '#0b0f14';
    roundRect(ctx, cx + cw - dp(52), y + dp(18), dp(36), dp(36), dp(11)); ctx.fill();
    text(ctx, done ? '✓' : fmtNum(i + 1), cx + cw - dp(34), y + dp(43), dp(16), done ? '#38d6a0' : '#eef2f7', 'center', true);
    text(ctx, l.title, cx + cw - dp(66), y + dp(32), dp(16), locked ? '#4a5563' : '#eef2f7', 'right', true);
    text(ctx, l.sub, cx + cw - dp(66), y + dp(53), dp(12.5), '#8d99a8');
    if (locked) {
      // قفل مرسوم (مش إيموجي)
      const lx = cx + dp(18), ly = y + dp(42);
      ctx.save();
      ctx.strokeStyle = '#5a6675'; ctx.lineWidth = dp(2);
      ctx.beginPath(); ctx.arc(lx, ly - dp(5), dp(5), Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#5a6675';
      roundRect(ctx, lx - dp(7.5), ly - dp(5), dp(15), dp(11), dp(2.5)); ctx.fill();
      ctx.restore();
    }
    game.zones.lessons.push({ x: cx, y, w: cw, h: ch, i });
    y += ch + dp(10);
  });
}

function drawHelp() {
  drawMenuBg(175);
  text(ctx, '‹ رجوع', dp(14), H * 0.075, dp(15), '#8d99a8', 'left');
  game.zones.helpBack = { x: dp(6), y: H * 0.045, w: dp(90), h: H * 0.045 };
  text(ctx, 'إزاي ألعب', W * 0.5, H * 0.075, dp(19), '#eef2f7', 'center', true);
  const lines = [
    ['الدبرياج (شمال)', 'اضغط على الذراع الشمال واسحب لتحت عشان تفصله. سيبه بالراحة عشان توصّل الحركة. لو سيبته مرة واحدة على الغيار، الموتور هيبطل.'],
    ['البنزين (يمين)', 'اضغط على المقبض اليمين ولفّه لتحت. سيبه يرجع لوحده = بنزين مقفول.'],
    ['الغيارات', 'الأول تحت، وبعدين طالع: N ← ٢ ← ٣ ← ٤ ← ٥. التبديل محتاج دبرياج.'],
    ['الفرامل', 'اضغط على الرافعة اليمين فوق المقبض عشان تفرمل. لو وقفت على غيار من غير دبرياج، الموتور هيبطل.'],
    ['المارش', 'عشان تدوّر: لازم تكون على N أو ساحب دبرياج. دوس المارش ثانية.'],
    ['الورشة', 'كل عطل ليه خطوات: شخّص، فك، غيّر، ركّب، وجرّب.']
  ];
  let y = H * 0.12;
  for (const [t, d] of lines) {
    card(dp(14), y, W - dp(28), dp(78), dp(14), '#0f141a', '#1e2631');
    text(ctx, t, W - dp(28), y + dp(26), dp(14), '#ff7a2f', 'right', true);
    wrapText(ctx, d, W - dp(28), y + dp(48), W - dp(56), dp(13), '#b9c4d1', dp(17));
    y += dp(88);
  }
}

// ================== الركوب ==================
function layoutRide() {
  const z = {};
  const cw = Math.min(W * 0.205, dp(90));
  const lx = dp(10), rx = W - cw - dp(10);
  const colTop = H * 0.575;
  const sliderH = H * 0.205;
  const btnH = Math.max(dp(52), H * 0.056);
  const gap = dp(12);
  z.clutch = { x: lx, y: colTop, w: cw, h: sliderH };
  z.throttle = { x: rx, y: colTop, w: cw, h: sliderH };
  z.up = { x: lx, y: colTop + sliderH + gap, w: cw, h: btnH };
  z.down = { x: lx, y: colTop + sliderH + gap + btnH + gap, w: cw, h: btnH };
  z.brake = { x: rx, y: colTop + sliderH + gap, w: cw, h: btnH };
  z.start = { x: rx, y: colTop + sliderH + gap + btnH + gap, w: cw, h: btnH };
  z.pause = { x: dp(10), y: H * 0.022 + safeTop, w: dp(52), h: dp(44) };
  game.zones.ride = z;
  return z;
}

function inRect(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

function drawRide(dt, now) {
  const z = layoutRide();

  // ===== المشهد ثلاثي الأبعاد =====
  if (S3D) {
    const kmhNow = bike.kmh();
    const leanDeg = game.steerS * (9 + Math.min(1, kmhNow / 45) * 15);
    S3D.renderStreet({
      kmh: kmhNow,
      lean: leanDeg,
      steer: game.steerS,
      dt: dt,
      gear: bike.gear,
      throttle: game.throttle,
      brake: game.brake,
      engineOn: bike.engineOn,
      shake: game.shake,
      hd: game.debugHd
    });
  }

  drawHud();
  drawControls();
  cockpit.drawSpeedo(ctx, W, H, bike.kmh(), bike.gear, bike.gearLabel(), game.speedoSmooth);
  drawToast(now);
}

function drawHud() {
  if (game.dbgOn && S3D && S3D.getHeading) {
    text(ctx, 'kmh=' + bike.kmh().toFixed(0) + ' st=' + game.steerS.toFixed(2) + ' hd=' + S3D.getHeading().toFixed(2), W * 0.5, H * 0.30, dp(13), '#fff', 'center', true);
  }
  const z = game.zones.ride;
  ctx.fillStyle = 'rgba(12,16,22,0.72)';
  roundRect(ctx, z.pause.x, z.pause.y, z.pause.w, z.pause.h, dp(12)); ctx.fill();
  text(ctx, '❚❚', z.pause.x + z.pause.w / 2, z.pause.y + z.pause.h * 0.68, dp(12), '#cfd8e3', 'center');

  const bx = W * 0.16, bw = W - bx - dp(84);
  const by = H * 0.022 + safeTop;
  ctx.fillStyle = 'rgba(10,14,19,0.63)';
  roundRect(ctx, bx, by, bw, dp(74), dp(14)); ctx.fill();
  ctx.strokeStyle = 'rgba(34,43,54,1)'; ctx.lineWidth = 1;
  roundRect(ctx, bx, by, bw, dp(74), dp(14)); ctx.stroke();

  let title, body;
  if (game.mode === 0) {
    const l = LESSONS[game.lessonIndex];
    title = 'تمرين ' + fmtNum(game.lessonIndex + 1) + ' — ' + l.title;
    body = l.goal;
  } else { title = 'مشي حر'; body = 'اطلع الطريق. جرّب الغيارات والفرامل براحتك.'; }
  text(ctx, title, bx + bw - dp(11), by + dp(20), dp(12.5), '#ff7a2f', 'right', true);
  wrapText(ctx, body, bx + bw - dp(11), by + dp(38), bw - dp(22), dp(12.5), '#cdd6e1', dp(16));
}

function label(s, x, y, rgb) {
  const wpx = measure(ctx, s, dp(11)) + dp(16);
  const x0 = clamp(x - wpx / 2, dp(6), W - dp(6) - wpx);
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  roundRect(ctx, x0, y - dp(14), wpx, dp(20), dp(10));
  ctx.fill();
  ctx.restore();
  text(ctx, s, x0 + wpx / 2, y, dp(11), `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.95)`, 'center', true);
}

function partGlow(cx, cy, rx, ry, color, strength) {
  if (strength <= 0.01) return;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx * 1.1);
  g.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${0.46 * strength})`);
  g.addColorStop(0.62, `rgba(${color[0]},${color[1]},${color[2]},${0.17 * strength})`);
  g.addColorStop(1, `rgba(${color[0]},${color[1]},${color[2]},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawControls() {
  const z = game.zones.ride;
  if (!z || !z.clutch) return;

  const slider = (r, name, val, on, col) => {
    ctx.save();
    const rad = Math.min(r.w, r.h) * 0.30;
    // كبسولة الاسم فوق العنصر
    const lw = Math.min(r.w + dp(6), dp(96)), lh = dp(22);
    const lx2 = r.x + r.w / 2 - lw / 2, ly2 = r.y - lh - dp(6);
    ctx.fillStyle = 'rgba(8,13,19,0.80)';
    roundRect(ctx, lx2, ly2, lw, lh, dp(11)); ctx.fill();
    ctx.strokeStyle = on ? `rgba(${col[0]},${col[1]},${col[2]},0.95)` : 'rgba(150,168,186,0.45)';
    ctx.lineWidth = dp(1.2);
    roundRect(ctx, lx2, ly2, lw, lh, dp(11)); ctx.stroke();
    text(ctx, name, r.x + r.w / 2, ly2 + dp(15.5), dp(12.5), '#eaf2fa', 'center', true);

    // جسم السلايدر
    ctx.fillStyle = on ? 'rgba(20,30,40,0.88)' : 'rgba(9,14,20,0.62)';
    roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.fill();

    // ملى المستوى
    const v = Math.max(0, Math.min(1, val));
    const fh = v * (r.h - dp(8));
    if (fh > 2) {
      ctx.save();
      roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.clip();
      const grd = ctx.createLinearGradient(0, r.y + r.h, 0, r.y);
      grd.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.45)`);
      grd.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0.92)`);
      ctx.fillStyle = grd;
      ctx.fillRect(r.x + dp(3), r.y + r.h - fh - dp(4), r.w - dp(6), fh);
      ctx.restore();
    }

    // المقبض
    const knobY = r.y + r.h - dp(4) - v * (r.h - dp(8));
    ctx.beginPath();
    ctx.arc(r.x + r.w / 2, Math.max(r.y + dp(16), Math.min(r.y + r.h - dp(16), knobY)), Math.min(r.w * 0.30, dp(17)), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.95)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = dp(1.6);
    ctx.stroke();

    // إطار
    ctx.strokeStyle = on ? `rgba(${col[0]},${col[1]},${col[2]},1)` : 'rgba(150,168,186,0.55)';
    ctx.lineWidth = on ? dp(2.4) : dp(1.5);
    roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.stroke();
    ctx.restore();
  };

  const btn = (r, name, on, col, round) => {
    ctx.save();
    const rad = round ? Math.min(r.w, r.h) / 2 : dp(14);
    ctx.fillStyle = on ? 'rgba(24,34,44,0.94)' : 'rgba(10,15,21,0.74)';
    roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.fill();
    ctx.strokeStyle = on ? `rgba(${col[0]},${col[1]},${col[2]},1)` : 'rgba(150,168,186,0.55)';
    ctx.lineWidth = on ? dp(2.4) : dp(1.5);
    roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.stroke();
    if (on) {
      ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.18)`;
      roundRect(ctx, r.x, r.y, r.w, r.h, rad); ctx.fill();
    }
    text(ctx, name, r.x + r.w / 2, r.y + r.h / 2 + dp(5), dp(13), on ? '#ffffff' : '#dbe6f1', 'center', true);
    ctx.restore();
  };

  slider(z.clutch, 'دبرياج', game.clutch, game.pointers.clutch != null, [255, 122, 47]);
  slider(z.throttle, 'بنزين', game.throttle, game.pointers.throttle != null, [56, 214, 160]);
  btn(z.up, 'غيار أعلى ▲', game.pointers.up != null, [150, 190, 240]);
  btn(z.down, 'غيار أقل ▼', game.pointers.down != null, [150, 190, 240]);
  btn(z.brake, 'فرامل', game.pointers.brake != null, [255, 90, 60]);
  btn(z.start, 'مارش', game.pointers.start != null, [255, 180, 60], true);
}

function drawToast(now) {
  if (now > game.toastUntil || !game.toast) return;
  const maxW = W - dp(60);
  ctx.save();
  ctx.font = `400 ${dp(13)}px "Tahoma","Geeza Pro",sans-serif`;
  ctx.direction = 'rtl';
  const lines = [];
  let line = '';
  for (const word of game.toast.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  const h = dp(24) + lines.length * dp(19);
  const w = maxW + dp(28);
  const x = (W - w) / 2, y = H * 0.13;
  ctx.fillStyle = game.toastKind === 2 ? 'rgba(9,38,29,0.95)' : (game.toastKind === 1 ? 'rgba(46,18,10,0.95)' : 'rgba(12,18,25,0.95)');
  roundRect(ctx, x, y, w, h, dp(14)); ctx.fill();
  ctx.strokeStyle = game.toastKind === 2 ? '#1d5a45' : '#3a2a1e';
  ctx.lineWidth = 1; roundRect(ctx, x, y, w, h, dp(14)); ctx.stroke();
  ctx.restore();
  lines.forEach((l, i) => {
    text(ctx, l, x + w - dp(14), y + dp(22) + i * dp(19), dp(13),
      game.toastKind === 2 ? '#7ce8bd' : (game.toastKind === 1 ? '#ffb08a' : '#dbe6f2'), 'right');
  });
}

// ================== وضع الاختبار (لينك) ==================
function applyDebugParams() {
  const q = new URLSearchParams(location.search);
  const unlock = q.get('unlock');
  if (unlock != null) game.unlocked = parseInt(unlock, 10);
  const screen = q.get('screen');
  const lesson = q.get('lesson');
  const job = q.get('job');
  if (screen === 'lessons') game.screen = SCREEN.LESSONS;
  else if (screen === 'help') game.screen = SCREEN.HELP;
  else if (screen === 'garage') { garage.open(game.fixed); game.screen = SCREEN.GARAGE; if (job) garage.openJobById(job); }
  else if (screen === 'ride' || screen === 'lesson') {
    const i = lesson ? parseInt(lesson, 10) - 1 : 0;
    startLesson(clamp(i, 0, LESSONS.length - 1));
    if (q.get('kmh')) { bike.speed = parseFloat(q.get('kmh')) / 3.6; bike.engineOn = true; }
  } else if (screen === 'free') {
    startFree();
    if (q.get('off')) { bike.engineOn = false; bike.rpm = 0; }
    if (q.get('kmh')) bike.speed = parseFloat(q.get('kmh')) / 3.6;
  }
  if (q.get('screen') === 'work') {
    workshop.open(q.get('job') || 'spark'); game.screen = SCREEN.WORK;
    const ff = parseInt(q.get('wstep') || '0', 10);
    for (let k = 0; k < ff; k++) workshop.advance();
    if (q.get('wturn')) { workshop.turn = { tool: 'wrench16', acc: Math.PI * 2 * parseFloat(q.get('wturn')), last: 0, id: 9, need: 3 }; workshop.anim.rot = workshop.turn.acc * 0.9; workshop.push3d(); }
    if (q.get('wdrag')) { workshop.drag = { tool: q.get('wdrag'), x: W * 0.5, y: H * 0.42, id: 9 }; }
  }
  game.dbgOn = q.get('dbg') != null;
  window.__wdbg = q.get('dbg') != null;
  if (q.get('demo')) {
    const fire = (type, x, y, id) => {
      const ev = new PointerEvent(type, { clientX: x, clientY: y, pointerId: id || 1, bubbles: true, pointerType: 'touch' });
      canvas.dispatchEvent(ev);
    };
    setTimeout(() => {
      const sx = W * 0.5, sy = H * 0.30;
      fire('pointerdown', sx, sy);
      let k = 0;
      const iv = setInterval(() => {
        k++;
        fire('pointermove', sx + k * 12, sy);
        if (k >= 12) { clearInterval(iv); setTimeout(() => fire('pointerup', sx + k * 12, sy), 900); }
      }, 130);
    }, 1500);
  }
  game.debugHd = q.get('hd') != null ? parseFloat(q.get('hd')) : null;
  if (q.get('steer') != null) { game.steerT = parseFloat(q.get('steer')) || 0; game.steerS = game.steerT; }
  game.debugKmh = q.get('kmh') ? parseFloat(q.get('kmh')) : null;
  if (game.debugKmh != null) game.speedoSmooth = game.debugKmh;
  if (q.get('hold')) {
    const want = q.get('hold');
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (tries > 100) { clearInterval(iv); return; }
      if (game.screen !== SCREEN.RIDE) return;
      if (!game.zones.ride || !game.zones.ride.clutch) { layoutRide(); }
      const z = game.zones.ride;
      if (!z || !z.clutch) return;
      clearInterval(iv);
      want.split(',').forEach((nm, k) => setTimeout(() => {
        const r = z[nm];
        if (!r) return;
        try { onDown({ preventDefault() {}, clientX: r.x + r.w / 2, clientY: r.y + (nm === 'clutch' || nm === 'throttle' ? r.h * 0.75 : r.h / 2), pointerId: 77 + k }); } catch (e) { window.__tapErr = String(e); }
      }, k * 900));
    }, 400);
  }
  if (q.get('dbg')) {
    setInterval(() => {
      document.title = 'gear=' + bike.gear + ' rpm=' + Math.round(bike.rpm) + ' kmh=' + Math.round(bike.speed * 3.6) + ' eng=' + (bike.engineOn ? 1 : 0) + ' clutch=' + game.clutch.toFixed(2) + ' thr=' + game.throttle.toFixed(2) + ' brk=' + game.brake.toFixed(2) + '/' + game.brakeTarget.toFixed(2) + ' scr=' + game.screen + ' err=' + (window.__tapErr || 'none') + ' WH=' + W + 'x' + H + ' z=' + JSON.stringify(game.zones.ride && game.zones.ride.clutch) + ' hit=' + (game.zones.ride && game.zones.ride.clutch ? inRect(game.zones.ride.clutch, game.zones.ride.clutch.x + 5, game.zones.ride.clutch.y + 10) : 'nz');
    }, 300);
  }
  if (q.get('tap')) {
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (game.screen !== SCREEN.HOME || tries > 60) { clearInterval(iv); return; }
      const z = (game.zones.home || [])[0];
      if (z) { clearInterval(iv); try { onDown({ preventDefault() {}, clientX: z.x + z.w / 2, clientY: z.y + z.h / 2, pointerId: 91 }); } catch (e) { window.__tapErr = String(e); } }
    }, 400);
  }
  if (q.get('press')) {
    game.clutch = 0.55; game.throttle = 0.65; game.brake = 0.85; game.brakeTarget = 1;
    game.pointers.clutch = 1; game.pointers.throttle = 2; game.pointers.brake = 3;
    game.debugHold = true;
  }
}

// ================== الدورة ==================
function loop(t) {
  const now = t || performance.now();
  let dt = game.lastT ? (now - game.lastT) / 1000 : 0.016;
  game.lastT = now;
  dt = Math.min(dt, 0.05);

  ctx.clearRect(0, 0, W, H);
  if (game.screen === SCREEN.RIDE) {
    if (!game.paused && !game.doneOpen) {
      if (game.debugHold) { game.clutch = 0.55; game.throttle = 0.65; game.brake = 0.85; }
      game.steerS += (game.steerT - game.steerS) * min(1, dt * 7);
      game.lean = game.steerS;
      // زحلقة لو لفّيت جامد على سرعة عالية
      const kmh0 = bike.kmh();
      if (Math.abs(game.steerS) > 0.72 && kmh0 > 48) game.slideT += dt; else game.slideT = max(0, game.slideT - dt * 2);
      if (game.slideT > 0.85) {
        game.slideT = -2.2;
        bike.speed *= 0.62;
        game.shake = 1;
        toast('العجل زحلق! هدّي السرعة قبل ما تلف', 1, 2200);
        sound.screech && sound.screech();
      }
      game.shake = max(0, game.shake - dt * 2.2);
      bike.update(dt, game.throttle, game.clutch, game.brake, game.lean);
      if (game.debugKmh != null) { bike.speed = game.debugKmh / 3.6; bike.engineOn = true; bike.gear = 4; bike.rpm = 4300; bike.takeEvents(); }
      handleBikeEvents();
      game.speedoSmooth += (bike.kmh() - game.speedoSmooth) * min(1, dt * 9);
      if (game.mode === 0 && !game.lessonDone) {
        const msg = LESSONS[game.lessonIndex].win(bike, game);
        if (msg) completeLesson(msg);
      }
    }
    sound.update(bike.rpm, game.throttle, bike.engineOn);
    drawRide(dt, now);
    if (game.paused) drawPause();
    if (game.doneOpen) drawDone();
  } else if (game.screen === SCREEN.HOME) {
    drawHome();
  } else if (game.screen === SCREEN.LESSONS) {
    drawLessons();
  } else if (game.screen === SCREEN.HELP) {
    drawHelp();
  } else if (game.screen === SCREEN.WORK) {
    if (S3D) { S3D.renderBench({ t: now * 0.001 }); }
    workshop.draw(ctx, W, H, dt);
  } else if (game.screen === SCREEN.GARAGE) {
    if (S3D) S3D.renderGarage({ spin: garage.panelOpen ? -0.25 : 0, t: now * 0.001, close: /(^|[?&])close=1/.test(location.search) });
    garage.draw(ctx, W, H, null, dp);
    drawToast(now);
  }
  requestAnimationFrame(loop);
}

function handleBikeEvents() {
  for (const e of bike.takeEvents()) {
    if (e.type === 'stall') toast('الموتور بطل! ' + (e.reason || '') + ' اسحب الدبرياج وحطه على N ودوّر تاني.', 1, 3200);
    else if (e.type === 'deny') toast(e.reason || '', 0, 1500);
    else if (e.type === 'crankfail') toast('الموتور مش بيلقط. اتأكد إنك على N أو ساحب دبرياج.', 1, 2200);
    else if (e.type === 'fire') { sound.resume(); toast('الموتور اشتغل ✓', 2, 1600); }
    else if (e.type === 'shift' && e.reason === 'grind') toast('بدّلت من غير دبرياج — الموتور عضّ.', 1, 1800);
    else if (e.type === 'redline') toast('وصلت لآخر اللفات — بدّل.', 1, 1500);
  }
}

function completeLesson(msg) {
  game.lessonDone = true;
  game.doneOpen = true;
  game.unlocked = max(game.unlocked, game.lessonIndex + 1);
  saveProgress();
  toast(msg, 2, 2400);
}

// ================== التحكم ==================
function bindInput() {
  const unlockAudio = () => { if (sound) { sound.resume(); } };
  window.addEventListener('touchstart', unlockAudio, { passive: true });
  window.addEventListener('mousedown', unlockAudio);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onUp);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}

function onDown(e) {
  e.preventDefault();
  sound.resume();
  const x = e.clientX, y = e.clientY;
  const id = e.pointerId;
  if (game.screen === SCREEN.WORK) { workshop.onDown(x, y, id, W, H); return; }

  if (game.screen === SCREEN.RIDE) {
    if (game.doneOpen) { handleDone(x, y); return; }
    if (game.paused) { handlePause(x, y); return; }
    const z = game.zones.ride;
    if (inRect(z.pause, x, y)) { game.paused = true; return; }
    if (inRect(z.clutch, x, y)) { game.pointers.clutch = id; game.clutch = clamp((y - z.clutch.y) / z.clutch.h, 0, 1); return; }
    if (inRect(z.throttle, x, y)) { game.pointers.throttle = id; game.throttle = clamp((y - z.throttle.y) / z.throttle.h, 0, 1); return; }
    if (inRect(z.brake, x, y)) { game.pointers.brake = id; game.brakeTarget = 1; return; }
    if (inRect(z.start, x, y)) { game.pointers.start = id; bike.pressStart(); sound.crank(); return; }
    if (inRect(z.up, x, y)) { game.pointers.up = id; bike.shiftUp(); return; }
    if (inRect(z.down, x, y)) { game.pointers.down = id; bike.shiftDown(); return; }
    // توجيه: اسحب في نص الشاشة فوق العدّاد
    if (y > H * 0.10 && y < H * 0.545) { game.pointers.steer = id; game.steerX = x; game.steerAnchor = x; return; }
    return;
  }

  if (game.screen === SCREEN.HOME) {
    for (const z of game.zones.home || []) {
      if (inRect(z, x, y)) {
        if (z.i === 0) startFree();
        else if (z.i === 1) game.screen = SCREEN.LESSONS;
        else if (z.i === 2) { garage.open(game.fixed); game.screen = SCREEN.GARAGE; }
        else game.screen = SCREEN.HELP;
        return;
      }
    }
    return;
  }

  if (game.screen === SCREEN.LESSONS) {
    if (inRect(game.zones.lessonsBack, x, y)) { game.screen = SCREEN.HOME; return; }
    for (const z of game.zones.lessons || []) {
      if (inRect(z, x, y)) { startLesson(z.i); return; }
    }
    return;
  }

  if (game.screen === SCREEN.HELP) {
    if (inRect(game.zones.helpBack, x, y)) { game.screen = SCREEN.HOME; return; }
    return;
  }

  if (game.screen === SCREEN.GARAGE) {
    game.garageDragY = y;
    if (garage.onTouch(x, y, W, H, dp)) return;
    game.screen = SCREEN.HOME;
    return;
  }
}

function onMove(e) {
  const x = e.clientX, y = e.clientY, id = e.pointerId;
  if (game.screen === SCREEN.WORK) { workshop.onMove(x, y, id, W, H); return; }
  if (game.screen === SCREEN.RIDE) {
    const z = game.zones.ride;
    if (game.pointers.clutch === id) game.clutch = clamp((y - z.clutch.y) / z.clutch.h, 0, 1);
    if (game.pointers.throttle === id) game.throttle = clamp((y - z.throttle.y) / z.throttle.h, 0, 1);
    if (game.pointers.steer === id) {
      game.steerX = x;
      game.steerT = clamp((x - game.steerAnchor) / (W * 0.30), -1, 1);
    }
  } else if (game.screen === SCREEN.GARAGE && game.garageDragY != null) {
    garage.onScroll(y - game.garageDragY, W, H, dp);
    game.garageDragY = y;
  }
}

function onUp(e) {
  const id = e.pointerId;
  if (game.screen === SCREEN.WORK) { workshop.onUp(e.clientX, e.clientY, id, W, H); return; }
  if (game.pointers.clutch === id) { game.pointers.clutch = null; game.clutch = 0; }
  if (game.pointers.throttle === id) { game.pointers.throttle = null; game.throttle = 0; }
  if (game.pointers.brake === id) { game.pointers.brake = null; game.brakeTarget = 0; game.brake = 0; }
  if (game.pointers.start === id) { game.pointers.start = null; bike.releaseStart(); }
  if (game.pointers.up === id) game.pointers.up = null;
  if (game.pointers.down === id) game.pointers.down = null;
  if (game.pointers.steer === id) { game.pointers.steer = null; game.steerT = 0; }
  if (game.screen === SCREEN.GARAGE) game.garageDragY = null;
}

function startLesson(i) {
  if (i > game.unlocked) { toast('خلّص اللي قبله الأول', 1, 2000); return; }
  game.mode = 0;
  game.lessonIndex = i;
  game.lessonDone = false;
  game.lessonHold = 0;
  LESSONS[i].setup(bike);
  game.clutch = 0; game.throttle = 0; game.brake = 0; game.brakeTarget = 0; game.lean = 0;
  game.paused = false; game.doneOpen = false;
  game.speedoSmooth = bike.kmh();
  game.screen = SCREEN.RIDE;
  toast(LESSONS[i].hint, 0, 3600);
}

function startFree() {
  game.mode = 1;
  bike.reset();
  bike.engineOn = true;
  bike.rpm = 1450;
  bike.gear = 1;
  game.clutch = 0; game.throttle = 0; game.brake = 0; game.brakeTarget = 0; game.lean = 0;
  game.paused = false; game.doneOpen = false;
  game.speedoSmooth = 0;
  game.screen = SCREEN.RIDE;
}

// أزرار الإيقاف والإنهاء
function drawPause() {
  ctx.fillStyle = 'rgba(4,6,9,0.82)';
  ctx.fillRect(0, 0, W, H);
  const cw = W * 0.8, cx = (W - cw) / 2;
  let y = H * 0.36;
  card(cx, y, cw, H * 0.42, dp(20), '#151c25', '#2a3440');
  text(ctx, 'واقف', W * 0.5, y + dp(34), dp(20), '#eef2f7', 'center', true);
  game.zones.pause = [];
  const bw = cw - dp(36), bx = cx + dp(18);
  let by = y + dp(54);
  ['كمّل', 'من الأول', 'اطلع للرئيسية'].forEach((label, i) => {
    card(bx, by, bw, dp(48), dp(14), i === 0 ? '#ff7a2f' : '#1d2530', i === 0 ? '#e05f16' : '#2b3542');
    text(ctx, label, bx + bw / 2, by + dp(31), dp(16), i === 0 ? '#1a0d04' : '#eef2f7', 'center', true);
    game.zones.pause.push({ x: bx, y: by, w: bw, h: dp(48), i });
    by += dp(56);
  });
}

function handlePause(x, y) {
  for (const z of game.zones.pause || []) {
    if (inRect(z, x, y)) {
      if (z.i === 0) { game.paused = false; }
      else if (z.i === 1) { game.paused = false; game.doneOpen = false; if (game.mode === 0) startLesson(game.lessonIndex); else startFree(); }
      else { game.paused = false; game.doneOpen = false; game.screen = SCREEN.HOME; }
      return;
    }
  }
}

function drawDone() {
  ctx.fillStyle = 'rgba(4,6,9,0.84)';
  ctx.fillRect(0, 0, W, H);
  const cw = W * 0.82, cx = (W - cw) / 2;
  const y = H * 0.33;
  card(cx, y, cw, H * 0.40, dp(22), '#151c25', '#2a3440');
  ctx.fillStyle = '#123027';
  ctx.beginPath(); ctx.arc(W * 0.5, y + dp(34), dp(24), 0, Math.PI * 2); ctx.fill();
  text(ctx, '✓', W * 0.5, y + dp(43), dp(24), '#38d6a0', 'center', true);
  text(ctx, 'خلصت «' + LESSONS[game.lessonIndex].title + '»', W * 0.5, y + dp(82), dp(18), '#eef2f7', 'center', true);
  const sub = game.lessonIndex + 1 < LESSONS.length ? 'جاهز للتمرين اللي بعده؟' : 'خلّصت كل التمارين. جرّب الورشة.';
  text(ctx, sub, W * 0.5, y + dp(106), dp(13), '#8d99a8', 'center');
  game.zones.done = [];
  const bw = cw - dp(36), bx = cx + dp(18);
  let by = y + dp(124);
  const labels = [game.lessonIndex + 1 < LESSONS.length ? 'التمرين اللي بعده' : 'افتح الورشة', 'للرئيسية'];
  labels.forEach((label, i) => {
    card(bx, by, bw, dp(48), dp(14), i === 0 ? '#ff7a2f' : '#1d2530', i === 0 ? '#e05f16' : '#2b3542');
    text(ctx, label, bx + bw / 2, by + dp(31), dp(16), i === 0 ? '#1a0d04' : '#eef2f7', 'center', true);
    game.zones.done.push({ x: bx, y: by, w: bw, h: dp(48), i });
    by += dp(56);
  });
}

function handleDone(x, y) {
  for (const z of game.zones.done || []) {
    if (inRect(z, x, y)) {
      if (z.i === 0) {
        if (game.lessonIndex + 1 < LESSONS.length) startLesson(game.lessonIndex + 1);
        else { garage.open(game.fixed); game.screen = SCREEN.GARAGE; }
      } else { game.screen = SCREEN.HOME; game.doneOpen = false; }
      return;
    }
  }
}

window.addEventListener('load', boot);
