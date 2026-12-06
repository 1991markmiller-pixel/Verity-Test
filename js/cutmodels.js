// Модели и эффекты для катсцен концовок (низкополигональные, из примитивов).
import * as THREE from 'three';
import { lambert, basic } from './psx.js';
import { part, merge } from './geo.js';
import { toTexture, rng } from './textures.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const sph = new THREE.SphereGeometry(1, 10, 8);
const vc = () => lambert({ vertexColors: true });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ================= ДЖАГГЕРНАУТ (своя версия, без эмблем) =================
export function buildJuggernaut() {
  const root = new THREE.Group();
  const A = 0x2a2c2e, B = 0x1c1d1f, C = 0x3a3d40, M = 0x4a4d50;
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.17 * s, 1.0, 0);
    hip.add(new THREE.Mesh(merge([
      part(cyl, B, 0, -0.25, 0, 0, 0, 0, 0.13, 0.5, 0.13),
      part(cyl, B, 0, -0.72, 0, 0, 0, 0, 0.11, 0.48, 0.11),
      part(box, C, 0, -0.52, 0.1, 0, 0, 0, 0.2, 0.2, 0.1),      // наколенник
      part(box, 0x141414, 0, -0.95, 0.05, 0, 0, 0, 0.2, 0.14, 0.32), // ботинок
    ]), vc()));
    root.add(hip); legs.push(hip);
  }
  root.add(new THREE.Mesh(merge([
    part(box, A, 0, 1.4, 0, 0, 0, 0, 0.66, 0.78, 0.42),        // корпус-броня
    part(box, B, 0, 0.98, 0, 0, 0, 0, 0.55, 0.2, 0.36),        // пояс
    part(box, C, -0.15, 1.3, 0.23, 0, 0, 0, 0.16, 0.18, 0.07), // подсумки
    part(box, C, 0.15, 1.3, 0.23, 0, 0, 0, 0.16, 0.18, 0.07),
    part(box, C, 0, 1.55, 0.23, 0, 0, 0, 0.4, 0.14, 0.06),
    part(box, B, 0, 0.75, 0.15, 0, 0, 0, 0.5, 0.35, 0.08),     // фартук
    part(box, 0x222426, 0, 1.45, -0.34, 0, 0, 0, 0.5, 0.7, 0.26), // ранец
    part(cyl, M, 0.2, 1.75, -0.34, 0, 0, 0, 0.03, 0.5, 0.03),  // трубки ранца
    part(cyl, M, -0.2, 1.7, -0.34, 0, 0, 0, 0.03, 0.4, 0.03),
    // шлем-купол с прорезью
    part(sph, A, 0, 1.98, 0, 0, 0, 0, 0.2, 0.22, 0.21),
    part(box, A, 0, 1.92, 0.12, 0, 0, 0, 0.3, 0.2, 0.12),
    part(box, 0x050505, 0, 1.97, 0.185, 0, 0, 0, 0.24, 0.035, 0.02), // прорезь
    part(box, B, 0, 1.78, 0.05, 0, 0, 0, 0.36, 0.08, 0.3),     // воротник
  ]), vc()));
  for (const s of [-1, 1]) { // огромные наплечники
    root.add(new THREE.Mesh(merge([part(sph, C, 0.42 * s, 1.72, 0, 0, 0, 0, 0.2, 0.15, 0.2)]), vc()));
  }
  // руки держат миниган у пояса
  const arms = new THREE.Mesh(merge([
    part(cyl, B, -0.4, 1.45, 0.1, 0.9, 0, 0.2, 0.09, 0.45, 0.09),
    part(cyl, B, 0.4, 1.45, 0.1, 0.9, 0, -0.2, 0.09, 0.45, 0.09),
    part(box, C, -0.25, 1.2, 0.42, 0, 0, 0, 0.14, 0.14, 0.16),
    part(box, C, 0.25, 1.2, 0.42, 0, 0, 0, 0.14, 0.14, 0.16),
  ]), vc());
  root.add(arms);
  // миниган: корпус + вращающийся блок из 6 стволов
  const gun = new THREE.Group(); gun.position.set(0.1, 1.15, 0.45); root.add(gun);
  gun.add(new THREE.Mesh(merge([
    part(box, 0x26282a, 0, 0, 0, 0, 0, 0, 0.22, 0.2, 0.42),
    part(box, 0x3a3020, -0.2, -0.05, -0.05, 0, 0, 0, 0.18, 0.22, 0.25), // короб с лентой
    part(box, M, 0, 0.14, -0.05, 0, 0, 0, 0.05, 0.08, 0.2),
  ]), vc()));
  const barrels = new THREE.Group(); barrels.position.z = 0.2; gun.add(barrels);
  const bg = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    bg.push(part(cyl, 0x303234, Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.42, Math.PI / 2, 0, 0, 0.018, 0.85, 0.018));
  }
  bg.push(part(cyl, M, 0, 0, 0.75, Math.PI / 2, 0, 0, 0.085, 0.05, 0.085));
  bg.push(part(cyl, M, 0, 0, 0.3, Math.PI / 2, 0, 0, 0.085, 0.05, 0.085));
  barrels.add(new THREE.Mesh(merge(bg), vc()));
  // вспышка выстрела
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('255,210,120'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flash.position.set(0, 0, 1.0); flash.scale.set(0.8, 0.8, 1); flash.visible = false;
  barrels.add(flash);
  root.userData = { legs, gun, barrels, flash };
  return root;
}

// ================= СКРОМНИК (SCP-096) =================
export function shyFaceTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#e4dcd2'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#101010';
  g.beginPath(); g.ellipse(22, 22, 6, 4, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(42, 22, 6, 4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a0606'; g.beginPath(); g.ellipse(32, 46, 9, 14, 0, 0, Math.PI * 2); g.fill(); // огромный открытый рот
  g.fillStyle = '#c9a8a0'; g.fillRect(29, 30, 6, 3);
  return toTexture(c, { repeat: false, smooth: true });
}

export function buildShy() {
  const skin = 0xe4dcd2;
  const mat = lambert({ color: skin });
  const root = new THREE.Group();
  const cylM = (rt, rb, h) => { const g = new THREE.CylinderGeometry(rt, rb, h, 6); g.translate(0, -h / 2, 0); return new THREE.Mesh(g, mat); };
  const hips = new THREE.Group(); hips.position.y = 1.15; root.add(hips);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.09 * s, 0, 0); hips.add(hip);
    hip.add(cylM(0.05, 0.04, 0.6));
    const knee = new THREE.Group(); knee.position.y = -0.6; hip.add(knee);
    knee.add(cylM(0.04, 0.03, 0.55));
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.2), mat); foot.position.set(0, -0.56, 0.05); knee.add(foot);
    legs.push({ hip, knee });
  }
  const spine = new THREE.Group(); hips.add(spine);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.62, 7), mat); torso.position.y = 0.33; spine.add(torso);
  const ribs = new THREE.Mesh(merge([0, 1, 2, 3].map(i => part(box, 0xbcae9e, 0, 0.42 + i * 0.06, 0.12, 0, 0, 0, 0.22, 0.015, 0.03))), vc());
  spine.add(ribs);
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.18 * s, 0.6, 0); spine.add(sh);
    sh.add(cylM(0.035, 0.03, 0.6));
    const el = new THREE.Group(); el.position.y = -0.6; sh.add(el);
    el.add(cylM(0.03, 0.025, 0.58));
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.08), lambert({ color: 0xc8a8a0 }));
    hand.position.y = -0.68; el.add(hand);
    arms.push({ sh, el });
  }
  const neck = new THREE.Group(); neck.position.y = 0.66; spine.add(neck);
  neck.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 6), mat));
  const head = new THREE.Group(); head.position.y = 0.2; neck.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat); skull.scale.set(0.9, 1.25, 1);
  head.add(skull);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 8, Math.PI / 2 - 0.9, 1.8, 0.5, 1.9), lambert({ map: shyFaceTex() }));
  face.scale.set(0.9, 1.25, 1);
  head.add(face);
  root.userData = { hips, spine, legs, arms, neck, head };
  return root;
}

// поза: sit 0..1 (1 — сидит, сгорбившись), run — фаза бега, runAmt 0..1
export function poseShy(m, sit, run = 0, runAmt = 0) {
  const u = m.userData;
  u.hips.position.y = 1.15 - sit * 0.95;
  u.spine.rotation.x = sit * 0.55 + runAmt * 0.35;
  for (let i = 0; i < 2; i++) {
    const k = i ? -1 : 1;
    u.legs[i].hip.rotation.x = -sit * 1.45 + Math.sin(run) * 0.8 * k * runAmt;
    u.legs[i].knee.rotation.x = sit * 2.3 + Math.max(0, Math.sin(run + (k > 0 ? 0 : Math.PI) + 1.2)) * 1.0 * runAmt;
    u.legs[i].hip.rotation.z = sit * 0.25 * k;
  }
}

// ================= БОЖЕСТВО =================
export function buildDeity() {
  const root = new THREE.Group();
  const skin = 0xc9a07c, toga = 0xe8e2d2, hair = 0xb8b4ac, gold = 0x9a7a4a;
  root.add(new THREE.Mesh(merge([
    part(cyl, skin, -0.13, 0.45, 0, 0, 0, 0, 0.08, 0.9, 0.08),   // ноги
    part(cyl, skin, 0.13, 0.45, 0, 0, 0, 0, 0.08, 0.9, 0.08),
    part(box, gold, -0.13, 0.2, 0.02, 0, 0, 0, 0.18, 0.4, 0.18),  // ремни сандалий
    part(box, gold, 0.13, 0.2, 0.02, 0, 0, 0, 0.18, 0.4, 0.18),
    part(cyl, toga, 0, 1.05, 0, 0, 0, 0, 0.3, 0.6, 0.24),          // юбка тоги
    part(box, skin, 0, 1.5, 0, 0, 0, 0, 0.56, 0.62, 0.3),          // торс
    part(box, toga, -0.1, 1.5, 0.02, 0, 0, 0.6, 0.18, 0.8, 0.32),  // тога через плечо
    part(box, gold, 0, 1.22, 0, 0, 0, 0, 0.58, 0.08, 0.32),        // пояс
    part(cyl, skin, -0.36, 1.35, 0, 0, 0, 0.12, 0.08, 0.7, 0.08),  // руки
    part(cyl, skin, 0.36, 1.35, 0, 0, 0, -0.12, 0.08, 0.7, 0.08),
    part(box, gold, -0.4, 1.12, 0, 0, 0, 0.12, 0.17, 0.2, 0.17),   // наручи
    part(box, gold, 0.4, 1.12, 0, 0, 0, -0.12, 0.17, 0.2, 0.17),
    part(sph, skin, 0, 1.98, 0, 0, 0, 0, 0.14, 0.17, 0.15),        // голова
    part(sph, hair, 0, 2.03, -0.04, 0, 0, 0, 0.17, 0.2, 0.17),     // волосы
    part(box, hair, 0, 1.88, -0.12, 0, 0, 0, 0.32, 0.4, 0.12),
    part(sph, hair, 0, 1.82, 0.1, 0, 0, 0, 0.12, 0.2, 0.08),       // борода
  ]), vc()));
  const eyeMat = basic({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.02), eyeMat);
    e.position.set(0.05 * s, 2.0, 0.14); root.add(e);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('255,250,230'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  glow.position.y = 1.4; glow.scale.set(3.2, 3.6, 1);
  root.add(glow);
  root.userData = { glow };
  return root;
}

// ================= ВЕРТОЛЁТ И РАКЕТА =================
export function buildHelicopter() {
  const root = new THREE.Group();
  const G = 0x2e3a2e, D = 0x1a1f1a;
  root.add(new THREE.Mesh(merge([
    part(box, G, 0, 1.3, 0, 0, 0, 0, 1.8, 1.4, 3.2),
    part(sph, G, 0, 1.25, 1.6, 0, 0, 0, 0.9, 0.7, 0.8),
    part(box, 0x9ab0c0, 0, 1.55, 1.95, -0.5, 0, 0, 1.3, 0.5, 0.3),   // стекло
    part(cyl, G, 0, 1.6, -3.0, Math.PI / 2, 0, 0, 0.22, 3.4, 0.22),  // хвост
    part(box, G, 0, 2.1, -4.6, 0, 0, 0, 0.1, 1.0, 0.6),
    part(box, D, -0.8, 0.1, 0, 0, 0, 0, 0.08, 0.08, 3.0),           // полозья
    part(box, D, 0.8, 0.1, 0, 0, 0, 0, 0.08, 0.08, 3.0),
    part(box, D, -0.65, 0.35, 0.6, 0, 0, 0.4, 0.06, 0.5, 0.06),
    part(box, D, 0.65, 0.35, 0.6, 0, 0, -0.4, 0.06, 0.5, 0.06),
    part(box, D, -0.65, 0.35, -0.6, 0, 0, 0.4, 0.06, 0.5, 0.06),
    part(box, D, 0.65, 0.35, -0.6, 0, 0, -0.4, 0.06, 0.5, 0.06),
    part(cyl, D, 0, 2.15, 0, 0, 0, 0, 0.12, 0.3, 0.12),
  ]), vc()));
  const rotor = new THREE.Mesh(merge([
    part(box, D, 0, 0, 0, 0, 0, 0, 9, 0.04, 0.3),
    part(box, D, 0, 0, 0, 0, Math.PI / 2, 0, 9, 0.04, 0.3),
  ]), vc());
  rotor.position.y = 2.32; root.add(rotor);
  const tail = new THREE.Mesh(merge([part(box, D, 0, 0, 0, 0, 0, 0, 0.04, 1.4, 0.15)]), vc());
  tail.position.set(0.12, 2.1, -4.6); root.add(tail);
  // прожектор: видимый конус света
  const coneG = new THREE.ConeGeometry(3.5, 14, 12, 1, true); coneG.translate(0, -7, 0);
  const beam = new THREE.Mesh(coneG, new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, 0.7, 1.8); beam.rotation.x = 0.25; root.add(beam);
  root.userData = { rotor, tail, beam };
  return root;
}

export function buildRocket() {
  return new THREE.Mesh(merge([
    part(cyl, 0xdddddd, 0, 0, 0, Math.PI / 2, 0, 0, 0.09, 1.0, 0.09),
    part(new THREE.ConeGeometry(1, 1, 8), 0xcc3322, 0, 0, 0.62, Math.PI / 2, 0, 0, 0.09, 0.25, 0.09),
    part(box, 0x888888, 0, 0, -0.45, 0, 0, 0, 0.35, 0.02, 0.15),
    part(box, 0x888888, 0, 0, -0.45, 0, 0, 0, 0.02, 0.35, 0.15),
  ]), vc());
}

// ================= ТЕКСТУРЫ И ЭФФЕКТЫ =================
const glowCache = {};
export function glowTex(rgb) {
  if (glowCache[rgb]) return glowCache[rgb];
  const c = canvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.35, `rgba(${rgb},0.6)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  glowCache[rgb] = t;
  return t;
}

export function concreteTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = rng(91);
  g.fillStyle = '#4a4c4c'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 700; i++) { g.fillStyle = ['#3c3e3e', '#565858', '#444646', '#2e3030'][(r() * 4) | 0]; g.fillRect((r() * 64) | 0, (r() * 64) | 0, 2, 1); }
  g.strokeStyle = 'rgba(20,20,20,0.6)'; g.beginPath(); g.moveTo(10, 0); g.lineTo(16, 30); g.lineTo(12, 64); g.stroke();
  g.fillStyle = 'rgba(30,20,10,0.25)'; g.fillRect(0, 50, 64, 14);
  return toTexture(c);
}

export function dawnTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#6a8ac8'); gr.addColorStop(0.45, '#f0b880'); gr.addColorStop(0.6, '#fff0c0'); gr.addColorStop(0.62, '#3a4a30'); gr.addColorStop(1, '#2a3420');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fff8e0'; g.beginPath(); g.arc(40, 38, 5, 0, Math.PI * 2); g.fill();
  return toTexture(c, { repeat: false, smooth: true });
}

// трещина в потолке, растёт по k 0..1
export function makeCrack() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const tex = toTexture(c, { repeat: false, smooth: true });
  const r = rng(7);
  const lines = [];
  for (let i = 0; i < 9; i++) {
    let x = 64, y = 64, a = i / 9 * Math.PI * 2 + r();
    const pts = [[x, y]];
    for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); }
    lines.push(pts);
  }
  const draw = (k, glow) => {
    g.clearRect(0, 0, 128, 128);
    if (glow > 0) {
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 60);
      gr.addColorStop(0, `rgba(255,255,240,${glow})`); gr.addColorStop(1, 'rgba(255,255,240,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    g.lineWidth = 2; g.lineCap = 'round';
    g.strokeStyle = glow > 0 ? `rgba(255,255,230,${0.6 + glow * 0.4})` : '#111';
    for (const pts of lines) {
      const n = Math.floor(k * (pts.length - 1));
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i <= n; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    tex.needsUpdate = true;
  };
  draw(0, 0);
  return { tex, draw };
}

// раскрытая тетрадь (вид из глаз) с надписью, которая появляется по буквам
export function makeOpenNotebook() {
  const c = canvas(256, 160), g = c.getContext('2d');
  const tex = toTexture(c, { repeat: false, smooth: true });
  const paper = (x) => {
    g.fillStyle = '#e8e0c4'; g.fillRect(x, 0, 128, 160);
    g.strokeStyle = 'rgba(80,100,140,0.35)'; g.lineWidth = 1;
    for (let y = 22; y < 160; y += 14) { g.beginPath(); g.moveTo(x + 8, y + 0.5); g.lineTo(x + 120, y + 0.5); g.stroke(); }
  };
  const draw = (letters, partial) => {
    paper(0); paper(128);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(126, 0, 4, 160);
    g.fillStyle = '#141414';
    g.font = 'italic bold 30px Georgia, serif';
    g.textBaseline = 'alphabetic';
    const word = 'VERITY';
    let x = 140;
    const xs = [];
    for (let i = 0; i < word.length; i++) {
      const w = g.measureText(word[i]).width;
      xs.push([x, x + w]);
      if (i < letters) g.fillText(word[i], x, 92);
      else if (i === letters && partial > 0) {
        g.save(); g.beginPath(); g.rect(x - 2, 60, (w + 4) * partial, 40); g.clip();
        g.fillText(word[i], x, 92); g.restore();
      }
      x += w + 1;
    }
    tex.needsUpdate = true;
    return xs;
  };
  draw(0, 0);
  const root = new THREE.Group();
  const left = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.25), basic({ map: tex }));
  left.geometry.attributes.uv.array.set([0, 1, 0.5, 1, 0, 0, 0.5, 0]);
  left.geometry.translate(-0.1, 0, 0);
  const rightPivot = new THREE.Group();
  const right = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.25), basic({ map: tex, side: THREE.DoubleSide }));
  right.geometry.attributes.uv.array.set([0.5, 1, 1, 1, 0.5, 0, 1, 0]);
  right.geometry.translate(0.1, 0, 0);
  rightPivot.add(right);
  const coverL = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.265), lambert({ color: 0x0d0d0d, side: THREE.DoubleSide }));
  coverL.geometry.translate(-0.1075, 0, -0.003);
  const coverR = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.265), lambert({ color: 0x0d0d0d, side: THREE.DoubleSide }));
  coverR.geometry.translate(0.1075, 0, -0.003);
  rightPivot.add(coverR);
  root.add(left, coverL, rightPivot);
  return { root, rightPivot, draw };
}

// Испуганное лицо Verity (улыбка гаснет)
export function scaredFaceTex() {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#cdb53c'; g.fillRect(0, 0, 128, 128);
  for (const x of [42, 86]) {
    const gr = g.createRadialGradient(x, 44, 2, x, 44, 18);
    gr.addColorStop(0, '#000'); gr.addColorStop(0.5, '#2a220c'); gr.addColorStop(1, 'rgba(120,100,30,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, 44, 18, 17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f0e8c0'; g.beginPath(); g.arc(x, 44, 3, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#2a0a05'; g.beginPath(); g.ellipse(64, 92, 12, 16, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5a4a18'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(24, 26); g.lineTo(52, 20); g.moveTo(104, 26); g.lineTo(76, 20); g.stroke();
  return toTexture(c, { repeat: false, smooth: true });
}

// ================= ЧАСТИЦЫ =================
export class Particles {
  constructor(max, { size = 0.08, color = 0xffffff, additive = true, gravity = 0, drag = 0 } = {}) {
    this.max = max; this.gravity = gravity; this.drag = drag;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      size, color, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.n = 0;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
  }
  emit(x, y, z, vx, vy, vz, life) {
    const i = this.n++ % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.life[i] = life;
  }
  burst(x, y, z, count, speed, life, up = 0) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.7);
      const r = Math.sqrt(1 - b * b);
      this.emit(x, y, z, Math.cos(a) * r * s, b * s + up, Math.sin(a) * r * s, life * (0.5 + Math.random() * 0.5));
    }
  }
  update(dt) {
    const d = Math.max(0, 1 - this.drag * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      this.vel[i * 3 + 1] -= this.gravity * dt;
      for (let k = 0; k < 3; k++) { this.vel[i * 3 + k] *= d; this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt; }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
