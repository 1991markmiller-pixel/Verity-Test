// Низкополигональные модели персонажей из примитивов (PS2-стиль).
import * as THREE from 'three';
import { lambert } from './psx.js';
import * as TX from './textures.js';

// Кусочек сферы спереди (+z) для лица-текстуры
function facePatch(r, tex, phiW = 1.9, thetaStart = 0.45, thetaLen = 1.75) {
  const g = new THREE.SphereGeometry(r, 12, 10, Math.PI / 2 - phiW / 2, phiW, thetaStart, thetaLen);
  // SphereGeometry: x = -r cos(phi) sin(theta), z = r sin(phi) sin(theta) → φ=π/2 смотрит в +z
  return new THREE.Mesh(g, lambert({ map: tex }));
}

// ---------- Добрая Verity: круглый жёлтый смайлик ----------
export function buildGoodVerity() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), lambert({ color: 0xe6c41f }));
  body.position.y = 0.6;
  const face = facePatch(0.603, TX.goodFaceTex(), 1.7, 0.6, 1.5);
  face.position.y = 0.6;
  root.add(body, face);
  root.userData.body = [body, face];
  return root;
}

// ---------- Злая Verity: истощённая высокая фигура ----------
export function buildEvilVerity() {
  const yellow = lambert({ color: 0xcdb53c });
  const dark = lambert({ color: 0xa8922e });
  const root = new THREE.Group();
  const cyl = (rt, rb, h, mat = yellow) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, 6);
    g.translate(0, -h / 2, 0); // ось сверху — удобно вращать в «суставе»
    return new THREE.Mesh(g, mat);
  };
  const sph = (r, mat = yellow) => new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);

  // ноги
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.085 * s, 1.44, 0);
    const thigh = cyl(0.05, 0.036, 0.74); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.74; hip.add(knee);
    const kneeBall = sph(0.042); knee.add(kneeBall);
    const shin = cyl(0.036, 0.028, 0.66); knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.22), yellow);
    foot.position.set(0, -0.67, 0.06); knee.add(foot);
    root.add(hip);
    legs.push({ hip, knee });
  }
  // таз, талия, грудь с рёбрами
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.14), yellow);
  pelvis.position.y = 1.47; root.add(pelvis);
  const waist = cyl(0.085, 0.1, 0.3); waist.position.y = 1.8; root.add(waist);
  const chestGeo = new THREE.CylinderGeometry(0.17, 0.11, 0.44, 8);
  const chest = new THREE.Mesh(chestGeo, lambert({ map: TX.ribsTex() }));
  chest.position.y = 1.98; chest.rotation.y = Math.PI; // рёбра смотрят вперёд
  chest.scale.z = 0.75;
  root.add(chest);
  for (const s of [-1, 1]) {
    const sh = sph(0.06); sh.position.set(0.19 * s, 2.15, 0); root.add(sh);
    const clav = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.03), dark);
    clav.position.set(0.1 * s, 2.17, 0.07); clav.rotation.z = -0.15 * s; root.add(clav);
  }
  // руки: очень длинные, почти до колен
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(0.21 * s, 2.14, 0);
    shoulder.rotation.z = 0.08 * s;
    const upper = cyl(0.036, 0.03, 0.62); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.62; shoulder.add(elbow);
    elbow.add(sph(0.034));
    const fore = cyl(0.03, 0.024, 0.6); elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.07), yellow);
    hand.position.y = -0.68; elbow.add(hand);
    for (let f = 0; f < 3; f++) { // длинные пальцы
      const fing = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.012), yellow);
      fing.position.set(0, -0.82, -0.025 + f * 0.025); elbow.add(fing);
    }
    root.add(shoulder);
    arms.push({ shoulder, elbow });
  }
  // шея и голова
  const neck = new THREE.Group(); neck.position.set(0, 2.17, 0.01); root.add(neck);
  const neckMesh = cyl(0.035, 0.045, 0.24); neckMesh.rotation.x = Math.PI; neckMesh.position.y = 0; neck.add(neckMesh);
  neck.rotation.x = 0.18;
  const head = new THREE.Group(); head.position.set(0, 0.36, 0.02); neck.add(head);
  const skull = sph(0.17); skull.geometry = new THREE.SphereGeometry(0.17, 10, 8); skull.scale.set(0.95, 1.18, 1.0);
  head.add(skull);
  const face = facePatch(0.172, TX.evilFaceTex(), 1.9, 0.5, 1.8);
  face.scale.set(0.95, 1.18, 1.0);
  head.add(face);
  head.rotation.x = -0.18;

  root.userData = { legs, arms, neck, head, phase: 0, t: 0 };
  return root;
}

// Анимация походки злой Verity: размашистые шаги, болтающиеся руки,
// раскачивание тела и резкие подёргивания головы.
export function animateEvil(model, dt, moveSpeed) {
  const u = model.userData;
  u.t += dt;
  u.phase += moveSpeed * dt * 1.75;              // шаги длиннее и реже
  const sw = Math.min(1, moveSpeed / 3);         // 0 — стоит, 1 — идёт в полную силу
  const s = Math.sin(u.phase), c = Math.cos(u.phase);
  for (let i = 0; i < 2; i++) {
    const k = i === 0 ? 1 : -1;
    // ноги: широкий шаг, колено высоко поднимается
    u.legs[i].hip.rotation.x = s * 0.85 * k * sw;
    u.legs[i].hip.rotation.z = 0.07 * k * sw;
    u.legs[i].knee.rotation.x = Math.max(0, Math.sin(u.phase + (k > 0 ? 0 : Math.PI) + 1.2)) * 1.35 * sw;
    // руки: длинные, тянутся вперёд и болтаются, локти «щёлкают»
    const flail = Math.sin(u.phase * 2 + i * 1.7 + u.t * 1.3);
    u.arms[i].shoulder.rotation.x = -s * 0.95 * k * sw - 0.35 * sw + Math.sin(u.t * 1.3 + i) * 0.04;
    u.arms[i].shoulder.rotation.z = 0.08 * k + (0.22 + 0.12 * Math.abs(s)) * k * sw;
    u.arms[i].elbow.rotation.x = -0.15 - (0.35 + 0.35 * (0.5 + 0.5 * flail)) * sw;
  }
  // тело переваливается с ноги на ногу и подпрыгивает на каждом шаге
  model.rotation.z = s * 0.08 * sw;
  model.position.y = Math.abs(c) * 0.06 * sw;
  // голова: кивает в такт шагам и иногда резко дёргается
  if (!u.twitch) u.twitch = { z: 0, x: 0 };
  if (Math.random() < dt * (0.6 + 1.6 * sw)) { u.twitch.z = (Math.random() - 0.5) * 0.9; u.twitch.x = (Math.random() - 0.5) * 0.5; }
  const decay = Math.min(1, dt * 6);
  u.twitch.z -= u.twitch.z * decay; u.twitch.x -= u.twitch.x * decay;
  u.head.rotation.z = Math.sin(u.t * 0.9) * 0.16 + u.twitch.z;
  u.head.rotation.x = -0.18 + Math.abs(s) * 0.14 * sw + u.twitch.x;
  return s;
}
