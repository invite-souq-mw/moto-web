import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { KTX2Loader } from '../vendor/KTX2Loader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';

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

// ================== موديل الموتوسيكل (CC0) ==================
let bikeGLB = null;

function loadBikeModel(url) {
  return new Promise((res) => {
    try {
      const loader = new GLTFLoader();
      try {
        const ktx2 = new KTX2Loader().setTranscoderPath('./vendor/basis/').detectSupport(renderer);
        loader.setKTX2Loader(ktx2);
        loader.setMeshoptDecoder(MeshoptDecoder);
      } catch (e) { }
      loader.load(url || './assets/models/sport_lod1.glb', (g) => res(g), undefined, (e) => {
        const pe = document.getElementById('err');
        if (pe) { pe.style.display = 'block'; pe.textContent += 'GLB: ' + (e && e.message || e) + '\n'; }
        res(null);
      });
    } catch (e) { res(null); }
  });
}

// عمل نسخة من الموديل وربط الأجزاء المتحركة
function makeBikeInstance() {
  if (!bikeGLB) return null;
  const root = bikeGLB.scene.clone(true);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; } });
  const g = new THREE.Group();
  root.rotation.y = Math.PI;   // الموديل بيبص على +Z — نلفّه عشان يبص على -Z زي الطريق
  g.add(root);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(); box.getSize(size);
  const center = new THREE.Vector3(); box.getCenter(center);
  // الموديل طوله على Z — نضبطه على الأرض ونوسّطه
  root.position.y -= box.min.y;
  root.position.x -= center.x;
  root.position.z -= center.z;
  const found = [];
  root.traverse((o) => { if (o.name) found.push(o.name); });
  const pe = document.getElementById('err');
  if (pe && Q.get('names')) { pe.style.display = 'block'; pe.textContent += 'NODES: ' + found.join(' | ') + '\n'; }
  const pick = (...names) => { for (const n of names) { const o = root.getObjectByName(n); if (o) return o; } return null; };
  const parts = {
    steer: pick('fork', 'handlebar'),
    frontWheel: pick('wheel_F', 'wheel-front'),
    rearWheel: pick('wheel_R', 'wheel-rear'),
    stand: pick('kickstand', 'side-stand')
  };
  if (parts.stand) parts.stand.visible = false;
  if (Q.get('names')) {
    const pe = document.getElementById('err');
    const wp = (o) => { if (!o) return 'none'; const v = new THREE.Vector3(); o.getWorldPosition(v); return v.toArray().map(n=>n.toFixed(2)).join(','); };
    const bb = new THREE.Box3().setFromObject(root);
    if (pe) { pe.style.display='block'; pe.textContent += 'STEER ' + wp(parts.steer) + ' FW ' + wp(parts.frontWheel) + ' RW ' + wp(parts.rearWheel) + ' bbox ' + bb.min.toArray().map(n=>n.toFixed(2)).join(',') + ' / ' + bb.max.toArray().map(n=>n.toFixed(2)).join(',') + '\n'; }
  }
  return { group: g, parts, size, root };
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

  // بيئة صغيرة للانعكاس الخفيف على الأسفلت
  const envTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#6f9ccc'); gr.addColorStop(0.42, '#cfd7dd');
    gr.addColorStop(0.52, '#e6dcc8'); gr.addColorStop(0.56, '#4a4741');
    gr.addColorStop(1, '#22201d');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    const t = new THREE.CanvasTexture(cv);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const roadTex = asphaltTexture();
  roadTex.repeat.set(3, 70);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 420),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.62, metalness: 0.12,
      envMap: envTex, envMapIntensity: 0.55 }));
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

  // محلات في الدور الأرضي + مظلات + لوحات
  const shopColors = [0x1f6f5a, 0x8a3b2a, 0x2a4a72, 0x6a4a1e, 0x3a3f46];
  for (let i = 0; i < 10; i++) {
    const sx = i % 2 ? 1 : -1;
    const zz = -6 - i * 22;
    const grp = new THREE.Group();
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 5.2), mat(0x2a2d31, 0.85, 0.1));
    front.position.set(sx * (ROAD_HALF + WALK_W - 0.2), 1.25, 0);
    grp.add(front);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x9fc4d6, roughness: 0.15, metalness: 0.6, emissive: 0x233b46, emissiveIntensity: 0.6 }));
    glass.position.set(sx * (ROAD_HALF + WALK_W - 0.36), 1.35, 0);
    grp.add(glass);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 4.8), mat(shopColors[i % shopColors.length], 0.75, 0.1));
    awning.position.set(sx * (ROAD_HALF + WALK_W - 0.85), 2.35, 0);
    awning.rotation.z = sx * 0.12;
    grp.add(awning);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x1a1c1f, emissive: 0xffb060, emissiveIntensity: 0.55, roughness: 0.5 }));
    sign.position.set(sx * (ROAD_HALF + WALK_W - 0.42), 2.85, 0);
    grp.add(sign);
    grp.position.z = zz;
    world.add(grp);
    movers.push(grp);
  }

  // إشارة مرور
  const tlGroup = new THREE.Group();
  const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 7), mat(0x2b3035, 0.6, 0.6));
  tlPole.position.y = 1.7;
  tlGroup.add(tlPole);
  const tlBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.2), mat(0x181a1d, 0.7, 0.3));
  tlBox.position.set(0, 3.1, 0.1);
  tlGroup.add(tlBox);
  const bulbs = [[0xff3b2f, 3.32], [0xffb020, 3.1], [0x2fd06a, 2.88]];
  bulbs.forEach(([col, y], idx) => {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.065, 12),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: idx === 2 ? 1.6 : 0.15, roughness: 0.4 }));
    b.position.set(0, y, 0.205);
    tlGroup.add(b);
  });
  tlGroup.position.set(ROAD_HALF + 0.9, 0, -34);
  world.add(tlGroup);
  movers.push(tlGroup);

  // مطبات
  for (let i = 0; i < 3; i++) {
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, ROAD_HALF * 2 - 0.6, 10, 1, false, 0, Math.PI),
      mat(0x4a4a4c, 0.95, 0.02));
    bump.rotation.z = Math.PI / 2;
    bump.position.set(0, 0.02, -46 - i * 60);
    world.add(bump);
    movers.push(bump);
  }

  // ناس واقفة على الرصيف
  const skin = [0x9a6b4a, 0x7a5138, 0xc59a76];
  const shirt = [0x2d4f7a, 0x7a2f2a, 0x3a5f45, 0x54595f, 0x8a6a2a];
  for (let i = 0; i < 9; i++) {
    const sx = i % 2 ? 1 : -1;
    const person = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 4, 8), mat(shirt[i % shirt.length], 0.9, 0.02));
    body.position.y = 0.95;
    person.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), mat(skin[i % skin.length], 0.9, 0.02));
    head.position.y = 1.45;
    person.add(head);
    for (const lx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.5, 3, 6), mat(0x23262b, 0.9, 0.02));
      leg.position.set(lx * 0.08, 0.4, 0);
      person.add(leg);
    }
    person.position.set(sx * (ROAD_HALF + rand(0.9, WALK_W - 0.4)), 0.16, -8 - i * 17 + rand(-3, 3));
    person.rotation.y = rand(0, 6.28);
    person.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    world.add(person);
    movers.push(person);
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

  const bikeObj = makeBikeInstance() || makeBike(0x8e1512, true);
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

  // نسيج الأرضية: خرسانة دافية ببقع زيت وشقوق
  const floorTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d');
    g.fillStyle = '#4a443b'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const v = Math.random();
      g.fillStyle = 'rgba(' + (v > 0.5 ? '255,240,215' : '20,16,12') + ',' + (Math.random() * 0.09) + ')';
      g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(12,10,8,0.42)'); gr.addColorStop(1, 'rgba(12,10,8,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(24,20,16,0.5)'; g.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      let x = Math.random() * 512, y = Math.random() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 5);
    return t;
  })();
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.04, color: 0xbfae97 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 18), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // حوائط: ألواح خشب دافية + طوب في الخلف (مش حيطة رمادي)
  const plankTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d');
    g.fillStyle = '#6b4c34'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 42) {
      g.fillStyle = 'rgba(' + (Math.random() > 0.5 ? '255,225,190' : '30,18,10') + ',0.10)';
      g.fillRect(0, y, 512, 40);
      g.fillStyle = 'rgba(20,12,6,0.5)'; g.fillRect(0, y + 40, 512, 3);
      for (let i = 0; i < 22; i++) {
        g.strokeStyle = 'rgba(40,24,12,0.18)'; g.lineWidth = 1;
        g.beginPath(); const yy = y + Math.random() * 40;
        g.moveTo(Math.random() * 200, yy); g.lineTo(200 + Math.random() * 312, yy + (Math.random() - 0.5) * 4); g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 1);
    return t;
  })();
  const wallMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.94, metalness: 0.02, color: 0xcbb69c });
  const brickTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const g = cv.getContext('2d');
    g.fillStyle = '#4a3b30'; g.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 16; row++) {
      for (let col = -1; col < 9; col++) {
        const off = (row % 2) * 32;
        const x = col * 64 + off, y = row * 32;
        const tone = 90 + Math.random() * 45;
        g.fillStyle = 'rgb(' + Math.round(tone) + ',' + Math.round(tone * 0.72) + ',' + Math.round(tone * 0.55) + ')';
        g.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.6);
    return t;
  })();
  const backMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.95, metalness: 0.02, color: 0xd8c3ab });
  const back = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 0.2), backMat);
  back.position.set(0, 2.3, -6.2);
  back.receiveShadow = true;
  room.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.6, 14), wallMat);
  left.position.set(-5.2, 2.3, 0);
  left.receiveShadow = true;
  room.add(left);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.6, 14), wallMat.clone());
  right.position.set(5.2, 2.3, 0);
  right.receiveShadow = true;
  room.add(right);
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 14), mat(0x39322b, 1, 0.02));
  ceiling.position.set(0, 4.6, 0);
  room.add(ceiling);
  // عوارض خشب في السقف
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(14, 0.18, 0.2), mat(0x4a3a2a, 0.95, 0.02));
    beam.position.set(0, 4.42, -5 + i * 3.2);
    room.add(beam);
  }

  // شباك بنور دافي على الحيطة الخلفية بدل باب الصاج
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.7, 0.16), mat(0x3d3227, 0.9, 0.05));
  winFrame.position.set(-1.4, 2.5, -6.05);
  room.add(winFrame);
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc98a, emissiveIntensity: 0.85, roughness: 0.4 }));
  winGlass.position.set(-1.4, 2.5, -5.95);
  room.add(winGlass);
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.05), mat(0x3d3227, 0.9, 0.05));
    bar.position.set(-2.3 + i * 0.9, 2.5, -5.93);
    room.add(bar);
  }

  // ظل ناعم تحت الموتوسيكل
  const contactTex = (function () {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(128, 64, 4, 128, 64, 120);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.42)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    return new THREE.CanvasTexture(cv);
  })();
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.5),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.72, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.014, 0.2);
  contact.rotation.z = -0.42;
  room.add(contact);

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
  const bikeObj = makeBikeInstance() || makeBike(0x14406e, false);
  if (bikeObj.parts && bikeObj.parts.stand) bikeObj.parts.stand.visible = false;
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

  // استاند خلفي (بادي ستاند)
  const pad = new THREE.Group();
  const padMat = mat(0x2a2e33, 0.45, 0.75);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8), padMat);
    post.position.set(sx * 0.17, 0.31, 0);
    pad.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), padMat);
    foot.position.set(sx * 0.17, 0.015, 0);
    pad.add(foot);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8), padMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.y = 0.6;
  pad.add(axle);
  pad.position.set(-0.62, 0, 0.16);
  room.add(pad);
  // شنطة عدة على الأرض
  const bag = new THREE.Group();
  const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.85, metalness: 0.05 }));
  bagBody.position.y = 0.17; bagBody.castShadow = true; bag.add(bagBody);
  const bagLid = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.34), mat(0x1e2a36, 0.85, 0.05));
  bagLid.position.y = 0.36; bag.add(bagLid);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 5, 12, Math.PI), mat(0x8a6a2a, 0.6, 0.5));
  handle.position.set(0, 0.42, 0); bag.add(handle);
  bag.position.set(-1.55, 0, 1.35);
  bag.rotation.y = 0.5;
  room.add(bag);
  // كرسي ورشة
  const stool = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 14), mat(0x7a2a22, 0.85, 0.05));
  seat.position.y = 0.52; stool.add(seat);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8), mat(0x3a3d42, 0.5, 0.7));
  post.position.y = 0.26; stool.add(post);
  for (let i = 0; i < 5; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.04), mat(0x3a3d42, 0.6, 0.6));
    leg.position.set(Math.cos(i * 1.256) * 0.15, 0.03, Math.sin(i * 1.256) * 0.15);
    leg.rotation.y = -i * 1.256; stool.add(leg);
  }
  stool.position.set(-2.4, 0, -2.1);
  room.add(stool);

  // إضاءة الورشة
  scene.add(new THREE.HemisphereLight(0xffdcb4, 0x4a3524, 1.55));
  scene.add(new THREE.AmbientLight(0xffd9b0, 0.42));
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
  const fill = new THREE.PointLight(0xffd0a0, 110, 16, 2);
  fill.position.set(3.4, 2.6, 3.0);
  scene.add(fill);
  const key = new THREE.DirectionalLight(0xffe3c0, 0.55);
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
export async function init(canvas) {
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

  const withTimeout = (pr, ms) => Promise.race([pr, new Promise((r) => setTimeout(() => r(null), ms))]);
  bikeGLB = await withTimeout(loadBikeModel(), 14000);
  if (!bikeGLB) bikeGLB = await withTimeout(loadBikeModel('./assets/models/sportbike2.glb'), 6000);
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
const VIEW = Q.get('view') || 'fp';
const CAM = {
  y: Q.get('cy') ? parseFloat(Q.get('cy')) : (VIEW === 'fp' ? 1.56 : 2.55),
  z: Q.get('cz') ? parseFloat(Q.get('cz')) : (VIEW === 'fp' ? 0.66 : 3.15),
  ly: Q.get('ly') ? parseFloat(Q.get('ly')) : (VIEW === 'fp' ? 0.86 : 0.92)
};

let headAng = 0;
export function getHeading() { return headAng; }
export function renderStreet(o) {
  if (!ready) return;
  const s = street;
  const kmh = o.kmh || 0;
  const mps = kmh / 3.6;
  const dt = o.dt || 0.016;
  const lean = (o.lean || 0) * Math.PI / 180;

  // عجل
  wheelAng -= mps / 0.31 * dt;
  const PT = s.bike.parts || {};
  if (PT.frontWheel) PT.frontWheel.rotation.x = wheelAng;
  if (PT.rearWheel) PT.rearWheel.rotation.x = wheelAng;

  // توجيه
  const steer = (o.steer || 0) * 0.30;
  if (PT.steer) PT.steer.rotation.y = lerp(PT.steer.rotation.y, steer, Math.min(1, dt * 8));

  // لفّة حقيقية: العالم بيلف حوالين الموتوسيكل فتبان الطريق كأنها بتلوى
  const steerIn = clamp(o.steer || 0, -1, 1);
  const turnRate = 1.15 / (1 + kmh / 30);
  if (o.hd != null) headAng = o.hd;
  else {
    headAng = clamp(headAng + steerIn * turnRate * dt, -0.19, 0.19);
    headAng *= Math.exp(-dt * 1.05);
  }
  s.world.rotation.y = -headAng;
  s.world.position.x = Math.sin(headAng) * 2.2;

  // اهتزاز بسيط لو العجل زحلق
  const sh = o.shake || 0;
  if (sh > 0.01) {
    const k = sh * 9;
    renderer.domElement.style.transform = 'translate(' + ((Math.random() - 0.5) * k).toFixed(1) + 'px,' + ((Math.random() - 0.5) * k).toFixed(1) + 'px)';
  } else if (renderer.domElement.style.transform) {
    renderer.domElement.style.transform = '';
  }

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
    cam.rotation.y += -headAng * 0.38;
    cam.rotation.z = -camLean * 0.62;
  } else {
    cam.position.set(
      Math.sin(camLean) * 1.15,
      CAM.y + camBob - Math.abs(camLean) * 0.14,
      CAM.z + speedPull + Math.cos(camLean) * 0.1
    );
    cam.lookAt(new THREE.Vector3(Math.sin(camLean) * -1.6, CAM.ly, -6.5));
    cam.rotation.y += -headAng * 0.38;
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
  if (g.bike.parts && g.bike.parts.tank) g.bike.parts.tank.visible = true;
  const cam = g.camera;
  const t = (o && o.t) || 0;
  const W = renderer.domElement.clientWidth || window.innerWidth;
  const H = renderer.domElement.clientHeight || window.innerHeight;
  const bh = Math.round(H * garageBand);
  cam.aspect = W / bh;
  cam.updateProjectionMatrix();
  const cz = (o && o.close) ? 2.45 : 3.05;
  const cy = (o && o.close) ? 1.02 : 1.30;
  const cx = (o && o.close) ? 1.85 : 2.05;
  cam.position.set(cx + Math.sin(t * 0.25) * 0.08, cy, cz);
  cam.lookAt(0, (o && o.close) ? 0.70 : 0.72, 0.05);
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

// ===== ورشة الصيانة: طاولة + قطعة لكل عطل =====
let benchRoot = null, benchCam = null, benchJob = null, benchApi = null;
const benchCamSpec = {
  spark: { cam: [0.50, 1.66, 1.34], look: [0.01, 1.12, 0.00] },
  air:   { cam: [0.50, 1.62, 1.26], look: [0.00, 1.12, 0.00] },
  chain: { cam: [0.52, 1.58, 1.24], look: [0.00, 1.12, 0.00] },
  brake: { cam: [0.50, 1.58, 1.20], look: [0.02, 1.14, 0.00] },
  oil:   { cam: [0.52, 1.60, 1.28], look: [0.00, 1.10, 0.00] }
};

function mkMat(color, rough, metal) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); }
function mkBox(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function mkCyl(rt, rb, h, seg, mat, x, y, z, parent, rx, rz) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
  m.castShadow = true; parent.add(m); return m;
}

function benchBuild(job) {
  if (!ready || !garage) return;
  if (benchRoot && benchJob === job) return;
  if (benchRoot) { garage.scene.remove(benchRoot); benchRoot = null; benchApi = null; }
  benchJob = job || 'spark';
  const scene = garage.scene;
  const root = new THREE.Group();
  root.position.set(0, 0, 1.25);
  root.rotation.y = -0.25;
  scene.add(root);
  benchRoot = root;

  const wood = mkMat(0x3a2b1e, 0.9, 0.05);
  mkBox(1.5, 0.07, 0.95, wood, 0, 0.90, 0, root);
  for (const sx of [-0.66, 0.66]) for (const sz of [-0.38, 0.38]) mkBox(0.07, 0.90, 0.07, wood, sx, 0.45, sz, root);

  mkBox(1.7, 1.15, 0.03, mkMat(0x241b14, 0.97, 0), -0.02, 1.28, -0.62, root);
  for (const sy of [1.10, 1.52]) mkBox(1.66, 0.03, 0.2, mkMat(0x3a2a1d, 0.92, 0), -0.02, sy, -0.52, root);
  for (let i = 0; i < 6; i++) {
    mkCyl(0.028, 0.028, 0.075, 12, mkMat([0x8a5a2b, 0x3f6b52, 0x7a3b34, 0x556070][i % 4], 0.6, 0.35), -0.62 + i * 0.115, 1.155, -0.52, root);
  }
  for (let i = 0; i < 4; i++) {
    mkBox(0.016, 0.14, 0.012, mkMat(0x8f969f, 0.35, 0.85), 0.30 + i * 0.09, 1.36, -0.60, root);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 6, 14), mkMat(0x8f969f, 0.35, 0.85));
    r.position.set(0.30 + i * 0.09, 1.44, -0.60); root.add(r);
  }

  const spot = new THREE.SpotLight(0xfff0d8, 2.4, 6, 0.85, 0.55, 1.4);
  spot.position.set(0.6, 2.6, 1.9);
  spot.target.position.set(0, 1.05, 1.25);
  root.add(spot); root.add(spot.target);

  benchApi = benchJob === 'air' ? buildAir(root)
    : benchJob === 'chain' ? buildChain(root)
    : benchJob === 'brake' ? buildBrake(root)
    : benchJob === 'oil' ? buildOil(root)
    : buildSpark(root);
}

function buildSpark(root) {
  const alu = mkMat(0x3f454d, 0.38, 0.72), dark = mkMat(0x1b1f24, 0.5, 0.55), boltMat = mkMat(0x9aa1aa, 0.28, 0.9);
  mkBox(0.26, 0.20, 0.24, alu, -0.02, 1.06, 0, root);
  for (let k = 0; k < 11; k++) mkBox(0.285, 0.008, 0.265, dark, -0.02, 0.978 + k * 0.0185, 0, root);
  const coverMat = mkMat(0x2e343b, 0.42, 0.68);
  mkBox(0.215, 0.030, 0.195, coverMat, -0.02, 1.176, 0, root);
  mkBox(0.19, 0.016, 0.17, coverMat, -0.02, 1.196, 0, root);
  mkBox(0.11, 0.012, 0.145, mkMat(0x3b424a, 0.35, 0.75), -0.045, 1.208, 0, root);
  for (const bx of [-0.078, 0.078]) for (const bz of [-0.072, 0.072]) mkCyl(0.011, 0.011, 0.013, 10, boltMat, -0.02 + bx, 1.207, bz, root);
  mkCyl(0.046, 0.046, 0.08, 22, mkMat(0x101317, 0.92, 0.1), 0.055, 1.15, 0, root);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 8, 24), alu);
  ring.rotation.x = Math.PI / 2; ring.position.set(0.055, 1.194, 0); root.add(ring);

  const grp = new THREE.Group(); grp.position.set(0.055, 1.155, 0); root.add(grp);
  const steel = mkMat(0xd3d8de, 0.26, 1.0);
  const dirty = mkMat(0x7a6a52, 0.95, 0.15), clean = mkMat(0xf2eee4, 0.5, 0.1);
  mkCyl(0.026, 0.026, 0.032, 6, steel, 0, 0.048, 0, grp);
  mkCyl(0.018, 0.018, 0.009, 18, steel, 0, 0.068, 0, grp);
  const ins = mkCyl(0.014, 0.017, 0.055, 18, dirty, 0, 0.092, 0, grp);
  mkCyl(0.006, 0.006, 0.018, 8, steel, 0, 0.128, 0, grp);
  const cap = mkBox(0.022, 0.02, 0.022, mkMat(0x12151a, 0.7, 0.3), 0, 0.143, 0, grp);

  return {
    anchor: new THREE.Vector3(0.055, 1.20, 0),
    apply(a) {
      grp.rotation.y = a.rot || 0;
      grp.rotation.x = a.partOut ? -0.10 : 0;
      grp.position.y = 1.155 + (a.partOut ? 0.13 : 0);
      cap.visible = a.capOn !== false;
      ins.material = a.fresh ? clean : dirty;
    }
  };
}

function buildAir(root) {
  const plastic = mkMat(0x3a4046, 0.62, 0.18), lidMat = mkMat(0x454c54, 0.55, 0.25), metal = mkMat(0xb9c0c8, 0.28, 0.92);
  mkBox(0.28, 0.17, 0.24, plastic, 0, 1.075, 0, root);
  mkBox(0.29, 0.014, 0.25, mkMat(0x22272c, 0.7, 0.2), 0, 1.163, 0, root);
  const boot = mkCyl(0.045, 0.05, 0.11, 16, mkMat(0x14171b, 0.9, 0.05), 0.17, 1.08, -0.02, root, 0, Math.PI / 2);
  mkCyl(0.052, 0.052, 0.012, 16, mkMat(0x6a727c, 0.4, 0.8), 0.225, 1.08, -0.02, root, 0, Math.PI / 2);
  const lid = new THREE.Group(); lid.position.set(0, 1.178, 0); root.add(lid);
  mkBox(0.30, 0.026, 0.26, lidMat, 0, 0, 0, lid);
  mkBox(0.13, 0.008, 0.05, mkMat(0x14181c, 0.9, 0.1), 0, 0.016, -0.03, lid);
  for (let g = 0; g < 4; g++) mkBox(0.11, 0.006, 0.006, mkMat(0x565e66, 0.5, 0.5), 0, 0.021, -0.05 + g * 0.014, lid);
  for (const hz of [-0.10, 0.10]) mkCyl(0.012, 0.012, 0.03, 8, mkMat(0x6a727c, 0.4, 0.8), -0.148, 0, hz, lid, 0, Math.PI / 2);
  const bolts = [];
  for (const bx of [-0.115, 0.115]) bolts.push(mkCyl(0.019, 0.019, 0.020, 6, metal, bx, 0.024, 0, lid));
  const latch = mkBox(0.035, 0.02, 0.03, metal, 0.148, -0.012, 0, lid);
  const filt = new THREE.Group(); filt.position.set(0, 1.10, 0); root.add(filt);
  const paperDirty = mkMat(0x6b6152, 0.95, 0.02), paperNew = mkMat(0xe8e2d2, 0.9, 0.02);
  const pleats = [];
  for (let k = 0; k < 7; k++) pleats.push(mkBox(0.20, 0.008, 0.18, paperDirty, 0, k * 0.010, 0, filt));
  mkBox(0.21, 0.078, 0.015, mkMat(0x2a2f36, 0.8, 0.1), 0, 0.03, 0.085, filt);
  mkBox(0.21, 0.078, 0.015, mkMat(0x2a2f36, 0.8, 0.1), 0, 0.03, -0.085, filt);
  return {
    anchor: new THREE.Vector3(0, 1.17, 0),
    apply(a) {
      lid.visible = a.coverOn !== false;
      latch.visible = lid.visible;
      for (const b of bolts) b.visible = lid.visible;
      filt.position.y = 1.10 + (a.partOut ? 0.10 : 0);
      filt.position.z = a.partOut ? 0.04 : 0;
      for (const p of pleats) p.material = a.fresh ? paperNew : paperDirty;
    }
  };
}

function buildChain(root) {
  const steel = mkMat(0x8e959e, 0.35, 0.85), darkSteel = mkMat(0x3a4048, 0.45, 0.8);
  const grp = new THREE.Group(); grp.position.set(-0.02, 1.13, 0); root.add(grp);
  mkCyl(0.085, 0.085, 0.018, 26, steel, 0, 0, 0, grp, Math.PI / 2, 0);
  for (let k = 0; k < 18; k++) {
    const t = (k / 18) * Math.PI * 2;
    mkBox(0.016, 0.016, 0.016, darkSteel, Math.cos(t) * 0.09, Math.sin(t) * 0.09, 0, grp);
  }
  const chainRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.011, 8, 40), mkMat(0x4a5058, 0.5, 0.75));
  grp.add(chainRing);
  const nut = mkCyl(0.034, 0.034, 0.028, 6, steel, 0, 0, 0.03, grp, Math.PI / 2, 0);
  mkCyl(0.012, 0.012, 0.05, 10, steel, 0, 0, 0.05, grp, Math.PI / 2, 0);
  const adj = mkBox(0.05, 0.03, 0.03, darkSteel, 0.10, -0.07, 0.03, grp);
  mkCyl(0.010, 0.010, 0.09, 10, steel, 0.10, -0.07, 0.03, grp, 0, Math.PI / 2);
  const grease = mkMat(0x2b1d0f, 0.35, 0.35), plain = mkMat(0x4a5058, 0.5, 0.75);
  return {
    anchor: new THREE.Vector3(-0.02, 1.13, 0.02),
    apply(a) {
      chainRing.scale.set(1, a.loose ? 1.0 : 0.82, 1);
      chainRing.position.y = a.loose ? -0.012 : 0;
      nut.rotation.z = a.nutLoose ? 0.5 : 0;
      adj.position.x = 0.10 - (a.tight ? 0.018 : 0);
      chainRing.material = a.grease ? grease : plain;
    }
  };
}

function buildBrake(root) {
  const discMat = mkMat(0xc8ced6, 0.3, 1.0), calMat = mkMat(0x8f969e, 0.42, 0.78), padMat = mkMat(0x6a5642, 0.9, 0.1), newPad = mkMat(0xd8bf7a, 0.65, 0.2);
  const grp = new THREE.Group(); grp.position.set(-0.02, 1.15, 0); root.add(grp);
  mkCyl(0.098, 0.098, 0.008, 34, discMat, 0, 0, 0, grp, Math.PI / 2, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.005, 8, 40), mkMat(0xdfe4ea, 0.22, 1.0));
  grp.add(rim);
  for (let k = 0; k < 14; k++) {
    const t = (k / 14) * Math.PI * 2;
    mkCyl(0.0085, 0.0085, 0.012, 10, mkMat(0x1c2024, 0.85, 0.15), Math.cos(t) * 0.066, Math.sin(t) * 0.066, 0, grp, Math.PI / 2, 0);
  }
  mkCyl(0.030, 0.030, 0.022, 16, mkMat(0x6a727c, 0.45, 0.8), 0, 0, 0.012, grp, Math.PI / 2, 0);
  const cal = new THREE.Group(); cal.position.set(0.072, 0.055, 0.012); grp.add(cal);
  mkBox(0.055, 0.075, 0.048, calMat, 0, 0, 0, cal);
  mkBox(0.030, 0.050, 0.056, calMat, -0.028, 0, 0, cal);
  const bolts = [mkCyl(0.010, 0.010, 0.014, 6, discMat, 0, 0.026, 0.026, cal, Math.PI / 2, 0), mkCyl(0.010, 0.010, 0.014, 6, discMat, 0, -0.026, 0.026, cal, Math.PI / 2, 0)];
  const pads = [mkBox(0.040, 0.026, 0.006, padMat, -0.030, 0.014, 0, cal), mkBox(0.040, 0.026, 0.006, padMat, -0.030, -0.014, 0, cal)];
  return {
    anchor: new THREE.Vector3(0.05, 1.20, 0.02),
    apply(a) {
      cal.position.x = 0.072 + (a.partOut ? 0.11 : 0);
      for (const b of bolts) b.visible = a.coverOn !== false;
      for (const p of pads) p.material = a.fresh ? newPad : padMat;
    }
  };
}

function buildOil(root) {
  const blockMat = mkMat(0x333941, 0.55, 0.55), steel = mkMat(0xaab1ba, 0.3, 0.9);
  // حامل خشب
  mkBox(0.34, 0.05, 0.30, mkMat(0x4a3727, 0.9, 0.05), 0.02, 0.955, 0.0, root);
  const grp = new THREE.Group(); grp.position.set(0.02, 1.10, 0.0); grp.rotation.x = -0.62; root.add(grp);
  mkBox(0.26, 0.17, 0.22, blockMat, 0, 0, 0, grp);
  for (let k = 0; k < 5; k++) mkBox(0.28, 0.008, 0.24, mkMat(0x1a1e23, 0.65, 0.4), 0, -0.055 + k * 0.028, 0, grp);
  const bolt = mkCyl(0.024, 0.024, 0.024, 6, steel, 0.05, -0.092, 0, grp);
  const filler = mkCyl(0.026, 0.026, 0.022, 14, mkMat(0xd0b040, 0.4, 0.45), -0.07, 0.098, 0.04, grp);
  const pan = mkCyl(0.072, 0.062, 0.085, 22, mkMat(0x23282e, 0.65, 0.45), 0.05, 0.995, 0.10, root);
  const oil = mkCyl(0.064, 0.064, 0.008, 22, mkMat(0x5c3a08, 0.14, 0.45), 0.05, 1.028, 0.10, root);
  const stream = mkCyl(0.007, 0.007, 0.10, 8, mkMat(0x6b4509, 0.16, 0.4), 0.05, 1.038, 0.07, root);
  const level = mkBox(0.010, 0.08, 0.010, mkMat(0x8a6a18, 0.5, 0.4), 0.145, 1.10, 0.0, root);
  oil.visible = false; stream.visible = false; level.visible = false;
  return {
    anchor: new THREE.Vector3(0.07, 1.03, 0.05),
    apply(a) {
      filler.visible = a.capOn !== false;
      bolt.rotation.y = a.rot || 0;
      stream.visible = !!a.drained && !a.boltBack;
      oil.visible = !!a.drained;
      level.visible = !!a.filled;
    }
  };
}

export function benchSet(job, anim) {
  if (!ready || !garage) return;
  benchBuild(job || 'spark');
  if (benchApi && benchApi.apply) benchApi.apply(anim || {});
}

export function renderBench(o) {
  if (!ready) return;
  benchBuild(benchJob || 'spark');
  const g = garage;
  const cam = benchCam = g.camera;
  const W = renderer.domElement.clientWidth || window.innerWidth;
  const H = renderer.domElement.clientHeight || window.innerHeight;
  cam.aspect = W / H;
  cam.fov = 38;
  cam.near = 0.05; cam.far = 80;
  if (benchRoot) {
    benchRoot.updateMatrixWorld(true);
    const spec = benchCamSpec[benchJob] || benchCamSpec.spark;
    const cp = new THREE.Vector3(spec.cam[0], spec.cam[1], spec.cam[2]); benchRoot.localToWorld(cp);
    const lp = new THREE.Vector3(spec.look[0], spec.look[1], spec.look[2]); benchRoot.localToWorld(lp);
    cam.position.copy(cp);
    cam.lookAt(lp);
  }
  cam.updateProjectionMatrix();
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.setScissor(0, 0, W, H);
  renderer.render(g.scene, cam);
}

export function benchProject(W, H) {
  if (!benchApi || !benchCam) return { x: (W || 0) * 0.5, y: (H || 0) * 0.42 };
  const v = benchApi.anchor.clone();
  benchRoot.localToWorld(v);
  v.project(benchCam);
  return { x: (v.x * 0.5 + 0.5) * (W || window.innerWidth), y: (1 - (v.y * 0.5 + 0.5)) * (H || window.innerHeight) };
}

export function benchInfo() {
  if (!benchApi || !benchCam) return 'n/a';
  return 'job ' + benchJob;
}
