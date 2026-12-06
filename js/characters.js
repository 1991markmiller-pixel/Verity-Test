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

// Анимация походки злой Verity: «сломанная кукла». Поза меняется рывками
// (без плавного перехода), иногда замирает на долю секунды; голова и плечи
// дёргаются невпопад с шагами.
export function animateEvil(model, dt, moveSpeed) {
  const u = model.userData;
  u.t += dt;
  u.phase += moveSpeed * dt * 1.9;
  const sw = Math.min(1, moveSpeed / 3);
  const s = Math.sin(u.phase);
  if (!u.pose) u.pose = { hold: 0 };
  const P = u.pose;
  P.hold -= dt;
  if (P.hold <= 0 || sw === 0) {
    // новый «кадр» позы
    P.hold = sw === 0 ? 0 : 0.07 + Math.random() * 0.11;
    if (Math.random() < 0.07 * sw) P.hold += 0.2 + Math.random() * 0.25; // замирает посреди шага
    const jerk = () => (Math.random() - 0.5) * sw;
    P.legs = [0, 1].map(i => {
      const k = i === 0 ? 1 : -1;
      return {
        hx: s * 0.65 * k * sw,
        kx: Math.max(0, Math.sin(u.phase + (k > 0 ? 0 : Math.PI) + 1.2)) * 1.0 * sw,
      };
    });
    P.arms = [0, 1].map(i => {
      const k = i === 0 ? 1 : -1;
      return {
        sx: -s * 0.45 * k * sw - 0.1 * sw + jerk() * 0.5,
        sz: 0.08 * k + (Math.random() < 0.12 * sw ? 0.5 * k : 0.06 * k * sw), // плечо вдруг дёргается вверх
        ex: -0.15 - (0.2 + Math.random() * 0.5) * sw,
      };
    });
    P.rz = jerk() * 0.12;
    P.y = Math.random() * 0.04 * sw;
    // голова: то застывает под неестественным углом, то резко дёргается
    if (Math.random() < 0.3 || sw === 0) {
      P.hz = sw === 0 ? Math.sin(u.t * 0.9) * 0.16 : (Math.random() - 0.5) * 0.9;
      P.hx = -0.18 + (sw === 0 ? 0 : (Math.random() - 0.5) * 0.45);
    }
  }
  for (let i = 0; i < 2; i++) {
    u.legs[i].hip.rotation.x = P.legs[i].hx;
    u.legs[i].hip.rotation.z = 0;
    u.legs[i].knee.rotation.x = P.legs[i].kx;
    u.arms[i].shoulder.rotation.x = P.arms[i].sx;
    u.arms[i].shoulder.rotation.z = P.arms[i].sz;
    u.arms[i].elbow.rotation.x = P.arms[i].ex;
  }
  model.rotation.z = P.rz;
  model.position.y = P.y;
  u.head.rotation.z = P.hz;
  u.head.rotation.x = P.hx;
  return s;
}
