import * as THREE from 'three';

// ================== أدوات ==================
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const Q = new URLSearchParams(location.search);

let renderer = null;
let street = null;
let garage = null;
let ready = false;
let envMap = null;

// ================== نسيج الأسفلت ==================
function asphaltTexture() {
  const s = 512, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  g.fillStyle = '#3d3d3f';
  g.fillRect(0, 0, s, s);
  const img = g.getImageData(0, 0, s, s), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 42;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * s, y = Math.random() * s, r = Math.random() * 1.9 + 0.4;
    g.fillStyle = Math.random() > 0.5 ? 'rgba(205,205,200,0.09)' : 'rgba(0,0,0,0.15)';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // شقوق رفيعة
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 14; i++) {
    g.lineWidth = Math.random() * 1.4 + 0.4;
    g.beginPath();
    let x = Math.random() * s, y = Math.random() * s;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += rand(-30, 30); y += rand(-30, 30); g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ================== نسيج واجهة عمارة ==================
function facadeTexture(base, trim, floors, cols, seed) {
  const w = 512, h = 512, cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.055})`;
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 44, 0, 7); g.fill();
  }
  const fh = h / floors, cw = w / cols;
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.22, y = f * fh + fh * 0.16;
      const ww = cw * 0.56, wh = fh * 0.54;
      g.fillStyle = trim;
      g.fillRect(x - 3, y - 3, ww + 6, wh + 6);
      const lit = Math.random();
      g.fillStyle = lit > 0.88 ? '#f0d29a' : lit > 0.52 ? '#2c3239' : '#15181c';
      g.fillRect(x, y, ww, wh);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(x + ww / 2 - 1, y, 2, wh);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(x, y, ww, wh * 0.18);
      if (f % 2 === 1 && Math.random() > 0.4) {
        g.fillStyle = 'rgba(18,18,18,0.5)';
        g.fillRect(x - cw * 0.1, y + wh, ww + cw * 0.2, 5);
        g.strokeStyle = 'rgba(26,26,26,0.7)'; g.lineWidth = 2;
        for (let b = 0; b <= 6; b++) {
          const bx = x - cw * 0.1 + (ww + cw * 0.2) * b / 6;
          g.beginPath(); g.moveTo(bx, y + wh - 20); g.lineTo(bx, y + wh); g.stroke();
        }
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.1)';
    g.fillRect(0, (f + 1) * fh - 3, w, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ================== السما ==================
function makeSky() {
  const geo = new THREE.SphereGeometry(300, 20, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x5d8cc4) },
      mid: { value: new THREE.Color(0xccd8e0) },
      bot: { value: new THREE.Color(0xe8e0cd) }
    },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying float h;\n' +
      'void main(){ float t = clamp(h,0.0,1.0); vec3 c = mix(mid, top, pow(t,0.72)); c = mix(bot, c, smoothstep(-0.05,0.12,h)); gl_FragColor = vec4(c,1.0); }'
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

// ================== مواد ==================
function mat(color, rough, metal) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough === undefined ? 0.6 : rough, metalness: metal === undefined ? 0.2 : metal });
}

// ================== الموتوسيكل ==================
function limb(a, b, r, material, seg) {
  const A = new THREE.Vector3(a[0], a[1], a[2]);
  const B = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(B, A);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r * 0.86, r, len, seg || 8);
  const m = new THREE.Mesh(geo, material);
  m.position.copy(A).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return m;
}

function makeBike(paintHex, withRider) {
  const g = new THREE.Group();
  const P = {};

  const paint = new THREE.MeshPhysicalMaterial({
    color: paintHex, metalness: 0.5, roughness: 0.26,
    clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.1
  });
  const black = mat(0x121417, 0.62, 0.3);
  const rubber = mat(0x0d0e10, 0.97, 0.0);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd2d7de, roughness: 0.16, metalness: 1.0, envMapIntensity: 1.3 });
  const dark = mat(0x262a30, 0.45, 0.8);
  const seatMat = mat(0x0b0d10, 0.85, 0.05);

  function wheel(z, isFront) {
    const wg = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.088, 12, 26), rubber);
    tyre.rotation.y = Math.PI / 2;
    wg.add(tyre);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.026, 8, 22), chrome);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12), dark);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.026), chrome);
      sp.rotation.x = i * Math.PI / 5;
      wg.add(sp);
    }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 20), chrome);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = isFront ? 0.06 : -0.06;
    wg.add(disc);
    return wg;
  }

  // ===== التوجيه: عجلة أمامية + شوكة + مقود =====
  const steerG = new THREE.Group();
  steerG.position.set(0, 0, -0.55);
  g.add(steerG);
  P.steer = steerG;

  const fw = wheel(0, true);
  fw.position.set(0, 0.315, -0.07);
  steerG.add(fw);
  P.frontWheel = fw;

  // عجلة خلفية
  const rw = wheel(0, false);
  rw.position.set(0, 0.315, 0.60);
  g.add(rw);
  P.rearWheel = rw;

  // شوكة
  for (const sx of [-1, 1]) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 10), chrome);
    upper.position.set(sx * 0.105, 0.80, 0.02);
    upper.rotation.x = 0.30;
    steerG.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.30, 10), dark);
    lower.position.set(sx * 0.105, 0.53, -0.045);
    lower.rotation.x = 0.30;
    steerG.add(lower);
  }
  // تاج الشوكة
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.10), dark);
  crown.position.set(0, 0.86, 0.055);
  steerG.add(crown);

  // مقص خلفي
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, 0.62), dark);
    sw.position.set(sx * 0.105, 0.36, 0.30);
    g.add(sw);
  }
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.30, 8), chrome);
  shock.position.set(0.06, 0.58, 0.44);
  shock.rotation.x = 0.55;
  g.add(shock);

  // محرك
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.36), dark);
  engine.position.set(0, 0.45, 0.02);
  g.add(engine);
  for (let i = 0; i < 5; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.016, 0.18), chrome);
    fin.position.set(0, 0.35 + i * 0.05, -0.03);
    g.add(fin);
  }
  const caseCov = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 16), chrome);
  caseCov.rotation.z = Math.PI / 2;
  caseCov.position.set(-0.17, 0.42, 0.10);
  g.add(caseCov);

  // ===== الخزنة (تانك) =====
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.30, 26, 18), paint);
  tank.scale.set(0.88, 0.60, 1.12);
  tank.position.set(0, 0.79, -0.18);
  g.add(tank);
  P.tank = tank;
  // تفصيلة فوق التانك (خط الوسط)
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.42), mat(0x1a1a1c, 0.5, 0.4));
  seam.position.set(0, 0.962, -0.18);
  g.add(seam);
  // غطا التانك
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 14), chrome);
  cap.position.set(0, 0.965, -0.05);
  g.add(cap);
  // بادج على الجناب
  for (const sx of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 16), chrome);
    badge.rotation.z = Math.PI / 2;
    badge.position.set(sx * 0.265, 0.80, -0.16);
    g.add(badge);
  }

  // الكرسي
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.10, 0.52), seatMat);
  seat.position.set(0, 0.85, 0.28);
  seat.rotation.x = -0.04;
  g.add(seat);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.14), seatMat);
  seatBack.position.set(0, 0.90, 0.52);
  g.add(seatBack);
  // الذيل
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.30), paint);
  tail.position.set(0, 0.86, 0.60);
  g.add(tail);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.015), mat(0xe9e7e0, 0.8, 0.1));
  plate.position.set(0, 0.70, 0.735);
  plate.rotation.x = -0.2;
  g.add(plate);
  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.03, 0.34), paint);
  fender.position.set(0, 0.72, 0.60);
  fender.rotation.x = 0.12;
  g.add(fender);
  for (const sx of [-1, 1]) {
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xc06a10, emissive: 0xa85508, emissiveIntensity: 0.9, roughness: 0.4 }));
    sig.position.set(sx * 0.10, 0.80, 0.725);
    g.add(sig);
  }
  P.tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x8e120f, emissive: 0x8a0f0a, emissiveIntensity: 1.1, roughness: 0.4 }));
  P.tailLight.position.set(0, 0.815, 0.735);
  g.add(P.tailLight);

  // ===== المقود =====
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.64, 10), chrome);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.985, 0.115);
  steerG.add(bar);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.135, 10), black);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.285, 0.985, 0.115);
    steerG.add(grip);
    const barEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), chrome);
    barEnd.rotation.z = Math.PI / 2;
    barEnd.position.set(sx * 0.355, 0.985, 0.115);
    steerG.add(barEnd);
    // مرايا
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.17, 6), chrome);
    stalk.position.set(sx * 0.30, 1.07, 0.10);
    stalk.rotation.z = sx * 0.28;
    steerG.add(stalk);
    const mirrorShell = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.085, 0.028), black);
    mirrorShell.position.set(sx * 0.335, 1.145, 0.095);
    mirrorShell.rotation.y = sx * 0.3;
    steerG.add(mirrorShell);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.062), mat(0x9fb3c4, 0.1, 0.9));
    glass.position.set(sx * 0.335, 1.145, 0.112);
    glass.rotation.y = sx * 0.3;
    steerG.add(glass);
    // دراع الفرامل / الدبرياج
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.013, 0.026), chrome);
    lever.position.set(sx * 0.235, 1.005, 0.055);
    lever.rotation.y = sx * 0.2;
    steerG.add(lever);
    P[sx < 0 ? 'leverL' : 'leverR'] = lever;
  }
  // عدّاد
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.085), black);
  dash.position.set(0, 1.035, 0.05);
  steerG.add(dash);
  const dashFace = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.035),
    new THREE.MeshStandardMaterial({ color: 0x1b2a24, emissive: 0x0d3a2a, emissiveIntensity: 0.7, roughness: 0.5 }));
  dashFace.position.set(0, 1.062, 0.052);
  dashFace.rotation.x = -Math.PI / 2 + 0.25;
  steerG.add(dashFace);

  // نور أمامي
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.10, 18), chrome);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.90, 0.16);
  steerG.add(head);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.088, 20),
    new THREE.MeshStandardMaterial({ color: 0xfff7e4, emissive: 0xfff0c8, emissiveIntensity: 2.4, roughness: 0.3 }));
  lens.position.set(0, 0.90, 0.105);
  lens.rotation.y = Math.PI;
  steerG.add(lens);

  // شكمان
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.60, 12), chrome);
  ex.rotation.x = Math.PI / 2 - 0.1;
  ex.position.set(0.185, 0.42, 0.34);
  g.add(ex);

  // ===== السواق =====
  if (withRider) {
    const cloth = mat(0x2b3444, 0.82, 0.06);
    const cloth2 = mat(0x1e2733, 0.85, 0.06);
    const glove = mat(0x14171d, 0.8, 0.08);
    const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0x38414f, metalness: 0.4, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.4 });
    const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1016, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.6 });

    // جسم
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.34, 5, 14), cloth);
    torso.position.set(0, 1.13, 0.28);
    torso.rotation.x = 0.34;
    g.add(torso);
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.16, 4, 12), cloth2);
    hips.position.set(0, 0.94, 0.36);
    hips.rotation.x = 1.2;
    g.add(hips);
    // كتفين
    for (const sx of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), cloth);
      sh.position.set(sx * 0.175, 1.27, 0.19);
      g.add(sh);
      // ذراع
      g.add(limb([sx * 0.19, 1.26, 0.18], [sx * 0.255, 1.00, 0.10], 0.055, cloth, 10));
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cloth);
      elbow.position.set(sx * 0.235, 1.10, 0.13);
      g.add(elbow);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), glove);
      hand.scale.set(1.0, 0.9, 1.25);
      hand.position.set(sx * 0.255, 0.995, 0.115);
      g.add(hand);
      // رجل
      g.add(limb([sx * 0.155, 0.95, 0.34], [sx * 0.305, 0.72, 0.02], 0.082, cloth, 10));
      g.add(limb([sx * 0.305, 0.72, 0.02], [sx * 0.30, 0.40, -0.06], 0.066, cloth, 10));
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.085, 0.20), mat(0x0c0e11, 0.9, 0.05));
      boot.position.set(sx * 0.30, 0.33, -0.10);
      g.add(boot);
    }
    // رقبة وخوذة
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 8), mat(0x8a6a55, 0.9, 0.02));
    neck.position.set(0, 1.36, 0.15);
    g.add(neck);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), helmetMat);
    helmet.scale.set(1.0, 1.05, 1.12);
    helmet.position.set(0, 1.47, 0.13);
    g.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.136, 16, 10, 0, Math.PI * 2, 0, 1.1), visorMat);
    visor.scale.set(0.96, 0.9, 1.06);
    visor.rotation.x = 1.35;
    visor.position.set(0, 1.46, 0.16);
    g.add(visor);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.26), mat(0xd8482c, 0.35, 0.3));
    stripe.position.set(0, 1.60, 0.13);
    g.add(stripe);
    const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.02), mat(0x8d97a6, 0.5, 0.35));
    backStripe.position.set(0, 1.20, 0.445);
    backStripe.rotation.x = 0.34;
    g.add(backStripe);
  }

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: P };
}

// ================== الشارع ==================
const ROAD_HALF = 4.4;
const WALK_W = 3.2;

function buildStreet() {
  const scene = new THREE.Scene();
  const FOG = 0xd3cfc4;
  scene.fog = new THREE.FogExp2(FOG, 0.0115);
  scene.add(makeSky());

  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 420);

  const world = new THREE.Group();
  scene.add(world);
  const movers = [];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), mat(0x4a463f, 1, 0));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  world.add(ground);

  const roadTex = asphaltTexture();
  roadTex.repeat.set(3, 70);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 420),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.94, metalness: 0.03 }));
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  world.add(road);

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.75 });
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 420), lineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(sx * (ROAD_HALF - 0.32), 0.011, 0);
    world.add(l);
  }
  const dashGeo = new THREE.PlaneGeometry(0.15, 3.0);
  const dashes = new THREE.InstancedMesh(dashGeo, lineMat, 60);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    m4.makeRotationX(-Math.PI / 2);
    m4.setPosition(0, 0.012, 30 - i * 6.4);
    dashes.setMatrixAt(i, m4);
  }
  dashes.instanceMatrix.needsUpdate = true;
  world.add(dashes);

  // أرصفة
  const walkMat = mat(0x8b8478, 0.95, 0.02);
  const kerbMat = mat(0xb5aea1, 0.9, 0.03);
  for (const sx of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(WALK_W, 0.16, 420), walkMat);
    walk.position.set(sx * (ROAD_HALF + WALK_W / 2), 0.08, 0);
    walk.receiveShadow = true;
    world.add(walk);
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 420), kerbMat);
    kerb.position.set(sx * (ROAD_HALF + 0.075), 0.1, 0);
    world.add(kerb);
  }

  // عمارات بنسيج مشترك
  const palette = [
    ['#c9b28c', '#8d7a58'], ['#b9a483', '#7d6c4f'], ['#cdbfa6', '#94866b'],
    ['#a89179', '#736250'], ['#d3c6ae', '#9a8d75'], ['#b7ab93', '#847a63'],
    ['#c2a894', '#8a7161'], ['#9c8f7d', '#6d6353']
  ];
  const facadePool = palette.map(([b, t]) => facadeTexture(b, t, 6, 4));
  let z = 24;
  for (let i = 0; i < 24; i++) {
    const depth = rand(9, 14);
    const height = rand(10, 25);
    const idx = (Math.random() * palette.length) | 0;
    const tex = facadePool[idx].clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, Math.max(1, Math.round(height / 16)));
    const facadeMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.02 });
    const topMat = mat(new THREE.Color(palette[idx][1]).getHex(), 1, 0.02);
    for (const sx of [-1, 1]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(depth, height, depth * 0.85),
        [facadeMat, facadeMat, topMat, topMat, facadeMat, facadeMat]);
      box.position.set(sx * (ROAD_HALF + WALK_W + depth / 2 - 0.3), height / 2 + 0.16, z - depth / 2);
      box.receiveShadow = true;
      world.add(box);
      movers.push(box);
      if (Math.random() > 0.45) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.3, 1.5, depth * 0.28), topMat);
        roof.position.set(box.position.x + rand(-1, 1), height + 0.85, box.position.z + rand(-1, 1));
        world.add(roof);
        movers.push(roof);
      }
    }
    z -= depth + rand(2.4, 4.6);
  }

  // أعمدة نور
  const poleMat = mat(0x2e3337, 0.55, 0.55);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1d2, emissive: 0xffd9a0, emissiveIntensity: 1.1, roughness: 0.4 });
  const poleGeo = new THREE.CylinderGeometry(0.085, 0.11, 6.4, 7);
  const armGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.5, 6);
  const lampGeo = new THREE.BoxGeometry(0.66, 0.13, 0.32);
  for (let i = 0; i < 13; i++) {
    for (const sx of [-1, 1]) {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 3.2; grp.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.rotation.z = Math.PI / 2; arm.position.set(-sx * 0.72, 6.3, 0); grp.add(arm);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(-sx * 1.4, 6.2, 0); grp.add(lamp);
      grp.position.set(sx * (ROAD_HALF + 0.5), 0, 16 - i * 23);
      world.add(grp);
      movers.push(grp);
    }
  }

  // عربيات واقفة على الرصيف (بسيطة بس بتدي حياة)
  const carColors = [0x9a9ea4, 0x2a3b52, 0x7a2a24, 0xd8d5cc, 0x3c4a3f];
  for (let i = 0; i < 8; i++) {
    const sx = Math.random() > 0.5 ? 1 : -1;
    const cg = new THREE.Group();
    const bodyMat = mat(carColors[i % carColors.length], 0.35, 0.6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.62, 4.0), bodyMat);
    body.position.y = 0.62; cg.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.5, 2.0), mat(0x1c232b, 0.25, 0.7));
    cabin.position.set(0, 1.12, -0.15); cg.add(cabin);
    for (const wx of [-1, 1]) for (const wz of [-1, 1]) {
      const wheelM = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12), mat(0x0d0e10, 0.95, 0));
      wheelM.rotation.z = Math.PI / 2;
      wheelM.position.set(wx * 0.82, 0.31, wz * 1.32);
      cg.add(wheelM);
    }
    cg.position.set(sx * (ROAD_HALF + 1.15), 0, -10 - i * 26 + rand(-6, 6));
    cg.rotation.y = sx > 0 ? Math.PI : 0;
    world.add(cg);
    movers.push(cg);
  }

  // إضاءة
  const hemi = new THREE.HemisphereLight(0xdce6f0, 0x6b6050, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2da, 2.0);
  sun.position.set(-6, 11, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.bias = -0.0011;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0xdfe9f5, 0.75);
  fill.position.set(3.5, 4.5, -6);
  scene.add(fill);
  scene.add(fill.target);

  const bikeObj = makeBike(0x8e1512, true);
  scene.add(bikeObj.group);

  return { scene, camera, world, movers, roadTex, sun, bike: bikeObj, lean: 0, bob: 0 };
}

// ================== الورشة ==================
function buildGarage() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e12);
  scene.fog = new THREE.Fog(0x0b0e12, 12, 26);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 60);

  const room = new THREE.Group();
  scene.add(room);

  const floorMat = mat(0x585a5d, 0.88, 0.06);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 18), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const wallMat = mat(0x8e8a80, 0.95, 0.02);
  const back = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 0.2), wallMat);
  back.position.set(0, 2.3, -6.2);
  back.receiveShadow = true;
  room.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.6, 14), wallMat);
  left.position.set(-5.2, 2.3, 0);
  left.receiveShadow = true;
  room.add(left);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.6, 14), mat(0x807c72, 0.95, 0.02));
  right.position.set(5.2, 2.3, 0);
  right.receiveShadow = true;
  room.add(right);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 14), mat(0x3a3c40, 1, 0.02));
  ceiling.position.set(0, 4.6, 0);
  room.add(ceiling);

  // باب صاج
  const doorTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#5a5f66'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y, 256, 3);
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, y + 4, 256, 2);
    }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
      g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 18, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.1, 0.12),
    new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.6, metalness: 0.5 }));
  door.position.set(0, 1.55, -6.05);
  room.add(door);

  // لوح العدّة (pegboard)
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 0.08), mat(0x6b5a44, 0.9, 0.05));
  board.position.set(-5.05, 1.9, -1.6);
  board.rotation.y = Math.PI / 2;
  room.add(board);
  const toolMat = mat(0x9aa2ab, 0.4, 0.85);
  for (let i = 0; i < 9; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, rand(0.3, 0.75), 0.05), toolMat);
    t.position.set(-5.0, 1.75 + rand(-0.2, 0.2), -2.9 + i * 0.32);
    room.add(t);
  }

  // طاولة عمل
  const bench = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.8), mat(0x5a4a36, 0.9, 0.05));
  top.position.y = 0.95; bench.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), mat(0x3a3d42, 0.7, 0.6));
    leg.position.set(sx * 1.35, 0.47, sz * 0.3);
    bench.add(leg);
  }
  const vise = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.16), mat(0x2f4a5a, 0.5, 0.7));
  vise.position.set(-1.1, 1.08, 0);
  bench.add(vise);
  bench.position.set(2.6, 0, -5.4);
  bench.rotation.y = -0.15;
  room.add(bench);

  // كفرات مركونة
  for (let i = 0; i < 3; i++) {
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.1, 10, 18), mat(0x121316, 0.95, 0));
    tyre.rotation.x = Math.PI / 2;
    tyre.position.set(-3.4, 0.11 + i * 0.2, -4.6);
    room.add(tyre);
  }
  // برميل زيت
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 16), mat(0x1f4a34, 0.7, 0.4));
  drum.position.set(3.9, 0.43, -3.6);
  room.add(drum);

  // الموتوسيكل على الاستاند
  const bikeObj = makeBike(0x14406e, false);
  bikeObj.group.position.set(0, 0.02, 0.2);
  bikeObj.group.rotation.y = -0.42;
  room.add(bikeObj.group);

  // رفوف وعدة
  const shelfMat = mat(0x4a4034, 0.9, 0.05);
  for (let i = 0; i < 3; i++) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 2.2), shelfMat);
    sh.position.set(4.9, 0.9 + i * 0.75, -3.4);
    room.add(sh);
    for (let k = 0; k < 4; k++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, rand(0.18, 0.32), rand(0.22, 0.34)),
        mat([0x8a5a2a, 0x2f5a3a, 0x4a4f57, 0x7a3a2a][k % 4], 0.85, 0.05));
      box.position.set(4.9, 0.99 + i * 0.75 + 0.12, -4.2 + k * 0.55);
      room.add(box);
    }
  }
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.55), mat(0x8f1f1c, 0.5, 0.5));
  chest.position.set(4.6, 0.48, 0.6);
  room.add(chest);
  for (let i = 0; i < 3; i++) {
    const dr = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.03), mat(0x2a2d31, 0.5, 0.6));
    dr.position.set(4.6, 0.28 + i * 0.29, 0.89);
    room.add(dr);
  }
  // خرطوم معلق
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 18, Math.PI * 1.4), mat(0x1d1f22, 0.9, 0.05));
  hose.position.set(-4.7, 2.6, -3.4);
  hose.rotation.y = Math.PI / 2;
  room.add(hose);

  // استاند
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.5), mat(0x2c3035, 0.6, 0.7));
  stand.position.set(0.18, 0.17, 0.25);
  room.add(stand);

  // إضاءة الورشة
  scene.add(new THREE.HemisphereLight(0xb6c8da, 0x5a5044, 1.9));
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const lamp1 = new THREE.SpotLight(0xffeccd, 380, 22, 0.95, 0.6, 1.6);
  lamp1.position.set(-1.5, 4.2, 1.4);
  lamp1.target.position.set(0, 0.6, 0);
  lamp1.castShadow = true;
  lamp1.shadow.mapSize.set(1024, 1024);
  lamp1.shadow.bias = -0.0015;
  scene.add(lamp1); scene.add(lamp1.target);
  const lamp2 = new THREE.SpotLight(0xffe4b8, 320, 22, 0.95, 0.6, 1.5);
  lamp2.position.set(2.8, 4.2, -2.2);
  lamp2.target.position.set(2.0, 0.6, -4.2);
  scene.add(lamp2); scene.add(lamp2.target);
  const fill = new THREE.PointLight(0xc6d8ec, 90, 16, 2);
  fill.position.set(3.4, 2.6, 3.0);
  scene.add(fill);
  const key = new THREE.DirectionalLight(0xdfe8f4, 0.75);
  key.position.set(2.6, 3.2, 4.0);
  key.target.position.set(0, 0.7, 0);
  scene.add(key); scene.add(key.target);

  // لمبات معلقة (شكل)
  for (const p of [[-1.6, 1.2], [2.6, -2.4]]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x3c4247, roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }));
    shade.position.set(p[0], 4.15, p[1]);
    room.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffeec2, emissiveIntensity: 3 }));
    bulb.position.set(p[0], 4.0, p[1]);
    room.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.35, 5), mat(0x1a1c1f, 0.9, 0));
    cord.position.set(p[0], 4.42, p[1]);
    room.add(cord);
  }

  return { scene, camera, bike: bikeObj };
}

// ================== التهيئة ==================
export function init(canvas) {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
      preserveDrawingBuffer: true, alpha: false
    });
  } catch (e) { return false; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  street = buildStreet();
  garage = buildGarage();

  // بيئة انعكاس بسيطة من السما
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const skyScene = new THREE.Scene();
    skyScene.add(makeSky());
    envMap = pmrem.fromScene(skyScene, 0.05).texture;
    street.scene.environment = envMap;
    street.scene.environmentIntensity = 0.55;
    garage.scene.environment = envMap;
    garage.scene.environmentIntensity = 0.25;
  } catch (e) { }

  resize();
  ready = true;
  return true;
}

export function resize(w, h) {
  if (!renderer) return;
  const W = w || window.innerWidth, H = h || window.innerHeight;
  renderer.setSize(W, H, false);
  for (const s of [street, garage]) {
    if (!s) continue;
    s.camera.aspect = W / H;
    s.camera.updateProjectionMatrix();
  }
}

let camLean = 0, camBob = 0, wheelAng = 0;
const VIEW = Q.get('view') || 'chase';
const CAM = {
  y: Q.get('cy') ? parseFloat(Q.get('cy')) : (VIEW === 'fp' ? 1.50 : 2.55),
  z: Q.get('cz') ? parseFloat(Q.get('cz')) : (VIEW === 'fp' ? 0.92 : 3.15),
  ly: Q.get('ly') ? parseFloat(Q.get('ly')) : (VIEW === 'fp' ? 1.18 : 0.92)
};

export function renderStreet(o) {
  if (!ready) return;
  const s = street;
  const kmh = o.kmh || 0;
  const mps = kmh / 3.6;
  const dt = o.dt || 0.016;
  const lean = (o.lean || 0) * Math.PI / 180;

  // عجل
  wheelAng -= mps / 0.31 * dt;
  s.bike.parts.frontWheel.rotation.x = wheelAng;
  s.bike.parts.rearWheel.rotation.x = wheelAng;

  // توجيه
  const steer = (o.steer || 0) * 0.30;
  s.bike.parts.steer.rotation.y = lerp(s.bike.parts.steer.rotation.y, steer, Math.min(1, dt * 8));

  // ميل الموتوسيكل
  camLean = lerp(camLean, lean, Math.min(1, dt * 5));
  s.bike.group.rotation.z = camLean;

  // حركة العالم
  const dz = mps * dt;
  for (const m of s.movers) {
    m.position.z += dz;
    if (m.position.z > 46) m.position.z -= 300;
  }
  s.roadTex.offset.y = (s.roadTex.offset.y + dz * 0.0175) % 1;

  // كاميرا السواق
  camBob = lerp(camBob, Math.sin(performance.now() * 0.011) * Math.min(1, mps / 12) * 0.008, 0.1);
  const cam = s.camera;
  const speedPull = Math.min(1, mps / 18) * 0.35;
  if (VIEW === 'fp') {
    cam.position.set(
      Math.sin(camLean) * 0.42,
      CAM.y + camBob - Math.abs(camLean) * 0.06,
      CAM.z + Math.cos(camLean) * 0.04
    );
    cam.lookAt(new THREE.Vector3(Math.sin(camLean) * -2.4, CAM.ly - Math.abs(camLean) * 0.55, -9));
    cam.rotation.z = -camLean * 0.62;
  } else {
    cam.position.set(
      Math.sin(camLean) * 1.15,
      CAM.y + camBob - Math.abs(camLean) * 0.14,
      CAM.z + speedPull + Math.cos(camLean) * 0.1
    );
    cam.lookAt(new THREE.Vector3(Math.sin(camLean) * -1.6, CAM.ly, -6.5));
    cam.rotation.z = -camLean * 0.42;
  }

  s.sun.position.set(cam.position.x - 6, 11, 5);
  s.sun.target.position.set(0, 0, -6);

  renderer.render(s.scene, cam);
}

let garageBand = 0.50;
export function renderGarage(o) {
  if (!ready) return;
  const g = garage;
  const spin = (o && o.spin) || 0;
  g.bike.group.rotation.y = -0.42 + spin;
  const cam = g.camera;
  const t = (o && o.t) || 0;
  const W = renderer.domElement.clientWidth || window.innerWidth;
  const H = renderer.domElement.clientHeight || window.innerHeight;
  const bh = Math.round(H * garageBand);
  cam.aspect = W / bh;
  cam.updateProjectionMatrix();
  const cz = (o && o.close) ? 1.95 : 3.05;
  const cy = (o && o.close) ? 1.15 : 1.30;
  const cx = (o && o.close) ? 1.15 : 2.05;
  cam.position.set(cx + Math.sin(t * 0.25) * 0.08, cy, cz);
  cam.lookAt(0, (o && o.close) ? 0.80 : 0.72, 0.05);
  renderer.setScissorTest(true);
  renderer.setViewport(0, H - bh, W, bh);
  renderer.setScissor(0, H - bh, W, bh);
  renderer.render(g.scene, cam);
  if (Q.get('dbg')) {
    const b = new THREE.Box3().setFromObject(g.bike.group);
    document.title = 'W=' + W + ' H=' + H + ' bh=' + bh + ' cw=' + renderer.domElement.clientWidth + ' ch=' + renderer.domElement.clientHeight + ' iw=' + innerWidth + ' ih=' + innerHeight + ' cam=' + cam.position.toArray().map(v=>v.toFixed(2)).join(',') + ' asp=' + cam.aspect.toFixed(2) + ' fov=' + cam.fov + ' bmin=' + b.min.toArray().map(v=>v.toFixed(2)).join(',') + ' bmax=' + b.max.toArray().map(v=>v.toFixed(2)).join(',');
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
}

// لقطة قريبة للموتوسيكل (من نفس المحرك)
export function renderCloseup(t) {
  if (!ready) return;
  const s = street;
  const cam = s.camera;
  const a = (t || 0) * 0.18;
  cam.position.set(Math.sin(a) * 2.3 + 0.6, 1.15 + Math.sin(a * 0.7) * 0.12, -1.9 + Math.cos(a) * 0.6);
  cam.lookAt(0, 0.72, 0);
  s.sun.position.set(-5, 10, 6);
  s.sun.target.position.set(0, 0.5, 0);
  renderer.render(s.scene, cam);
}

const ANCHORS = {
  clutch: [-0.255, 0.985, 0.115],
  throttle: [0.255, 0.985, 0.115],
  brake: [0.235, 1.005, 0.055],
  start: [0.175, 0.995, 0.07],
  tank: [0, 0.98, -0.20]
};

export function anchor(name) {
  if (!ready || !street) return null;
  const p = ANCHORS[name];
  if (!p) return null;
  const v = new THREE.Vector3(p[0], p[1], p[2]);
  street.bike.group.localToWorld(v);
  v.project(street.camera);
  const W = window.innerWidth, H = window.innerHeight;
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
}

export function isReady() { return ready; }
