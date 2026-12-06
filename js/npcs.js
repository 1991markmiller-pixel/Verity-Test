// Второстепенные персонажи: Хомяк и Мемный челик.
import * as THREE from 'three';
import { lambert } from './psx.js';
import { part, merge } from './geo.js';
import { toTexture } from './textures.js';
import { lineClear } from './physics.js';
import { R_CORR } from './map.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const sph = new THREE.SphereGeometry(1, 10, 8);
const vc = () => lambert({ vertexColors: true });

// ---------- общая «ходилка» по коридорам ----------
class Walker {
  constructor(level, nav) {
    this.level = level; this.nav = nav;
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.path = null; this.pi = 0;
  }
  goTo(x, z, corridorOnly = true) {
    const s = this.nav.nearest(this.pos.x, this.pos.z, true, corridorOnly);
    const g = this.nav.nearest(x, z, true, corridorOnly);
    const p = this.nav.path(s.id, g.id, corridorOnly);
    this.path = p ? [{ node: s }, ...p] : null;
    this.pi = 0;
    this.final = { x, z };
  }
  randomCorridorTarget(minD = 8, maxD = 26) {
    const c = this.nav.nodes.filter(n => n.room < 0 && n.x > -12 && n.x < 57);
    const ok = c.filter(n => { const d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z); return d > minD && d < maxD; });
    const list = ok.length ? ok : c;
    return list[(Math.random() * list.length) | 0];
  }
  // шаг по пути; true — дошёл
  follow(dt, speed) {
    if (!this.path) return true;
    let tx, tz;
    if (this.pi < this.path.length) { tx = this.path[this.pi].node.x; tz = this.path[this.pi].node.z; }
    else { tx = this.final.x; tz = this.final.z; }
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.3) {
      if (this.pi >= this.path.length) { this.path = null; return true; }
      this.pi++;
      return false;
    }
    // закрытая дверь на пути — NPC сами двери не открывают: ищем другую цель
    const st = Math.min(d, speed * dt);
    this.pos.x += dx / d * st; this.pos.z += dz / d * st;
    this.turnTo(dx, dz, dt);
    return false;
  }
  moveDirect(tx, tz, dt, speed) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.01) return d;
    const st = Math.min(d, speed * dt);
    this.pos.x += dx / d * st; this.pos.z += dz / d * st;
    this.turnTo(dx, dz, dt);
    return d;
  }
  turnTo(dx, dz, dt) {
    const want = Math.atan2(dx, dz);
    let a = want - this.yaw;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    this.yaw += a * Math.min(1, dt * 8);
  }
  clearTo(x, z, e = 0.2) { return lineClear(this.pos.x, this.pos.z, x, z, this.level.colliders, e); }
}

// ================= ХОМЯК =================
function buildHamster() {
  const root = new THREE.Group();
  const W = 0xe6e4e0, K = 0x111111;
  const body = new THREE.Mesh(merge([
    part(sph, W, 0, 0.28, 0, 0, 0, 0, 0.33, 0.29, 0.31),   // низ груши
    part(sph, W, 0, 0.5, 0.01, 0, 0, 0, 0.25, 0.27, 0.24),  // верх
    part(sph, 0xe0a0a0, 0, 0.52, 0.245, 0, 0, 0, 0.055, 0.05, 0.045), // розовый нос
    part(box, 0x6a2a2a, 0, 0.42, 0.25, 0, 0, 0, 0.12, 0.03, 0.02),   // рот
    part(box, 0xffffff, -0.014, 0.4, 0.262, 0, 0, 0, 0.022, 0.03, 0.01), // зубы
    part(box, 0xffffff, 0.014, 0.4, 0.262, 0, 0, 0, 0.022, 0.03, 0.01),
    // очки: две квадратные оправы и перемычка
    part(box, K, -0.09, 0.62, 0.225, 0, 0, 0, 0.13, 0.018, 0.02), part(box, K, -0.09, 0.53, 0.235, 0, 0, 0, 0.13, 0.018, 0.02),
    part(box, K, -0.152, 0.575, 0.228, 0, 0, 0, 0.018, 0.1, 0.02), part(box, K, -0.028, 0.575, 0.238, 0, 0, 0, 0.018, 0.1, 0.02),
    part(box, K, 0.09, 0.62, 0.225, 0, 0, 0, 0.13, 0.018, 0.02), part(box, K, 0.09, 0.53, 0.235, 0, 0, 0, 0.13, 0.018, 0.02),
    part(box, K, 0.152, 0.575, 0.228, 0, 0, 0, 0.018, 0.1, 0.02), part(box, K, 0.028, 0.575, 0.238, 0, 0, 0, 0.018, 0.1, 0.02),
    part(box, K, 0, 0.6, 0.24, 0, 0, 0, 0.06, 0.016, 0.02),
    part(box, K, -0.2, 0.6, 0.12, 0, 0.25, 0, 0.015, 0.015, 0.2), part(box, K, 0.2, 0.6, 0.12, 0, -0.25, 0, 0.015, 0.015, 0.2),
    // глаза-каракули за стёклами
    part(sph, 0x222222, -0.09, 0.575, 0.222, 0, 0, 0, 0.03, 0.03, 0.01),
    part(sph, 0x222222, 0.09, 0.575, 0.222, 0, 0, 0, 0.025, 0.025, 0.01),
    // пупок
    part(sph, 0xb8b4ae, 0.06, 0.2, 0.3, 0, 0, 0, 0.025, 0.025, 0.012),
  ]), vc());
  root.add(body);
  // ручка с поднятым пальцем
  const hand = new THREE.Group(); hand.position.set(-0.13, 0.34, 0.29); root.add(hand);
  hand.add(new THREE.Mesh(merge([
    part(sph, W, 0, 0, 0, 0, 0, 0, 0.045, 0.04, 0.035),
    part(box, W, 0, 0.06, 0, 0, 0, 0, 0.018, 0.08, 0.018),
  ]), vc()));
  // ножки
  const feet = [];
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(merge([part(sph, 0xd6d2cc, 0, 0.025, 0.05, 0, 0, 0, 0.06, 0.03, 0.08)]), vc());
    f.position.x = 0.12 * s; root.add(f); feet.push(f);
  }
  root.userData = { body, hand, feet };
  return root;
}

const HAMSTER_QS = [
  ['Сколько семечек влезает в щёку хомяка?', 'Все', 'Три'],
  ['Что хомяк делает ночью?', 'Бегает в колесе', 'Пишет диктант'],
  ['Какое слово самое вкусное?', 'Семечка', 'Контрольная'],
  ['Зачем хомяку очки?', 'Чтобы выглядеть умным', 'Чтобы видеть сквозь стены'],
  ['Кто главный в этой школе?', 'Хомяк, конечно', 'Директор'],
  ['Что лучше: семечка или две семечки?', 'Две семечки', 'Одна семечка'],
  ['Как хомяк говорит «привет»?', 'Пи-пи!', 'Му-у!'],
  ['Куда хомяк прячет секреты?', 'За щёку', 'В сейф'],
  ['Сколько будет «пи» плюс «пи»?', 'Пи-пи', 'Четыре'],
  ['Что хомяк берёт на контрольную?', 'Запас семечек', 'Калькулятор'],
];

export class Hamster extends Walker {
  constructor(scene, level, nav, audio) {
    super(level, nav);
    this.audio = audio;
    this.model = buildHamster();
    scene.add(this.model);
    this.reset();
  }

  reset() {
    const n = this.randomCorridorTarget(0, 999);
    this.pos.set(28.5, 0, 15);
    if (n) this.pos.set(n.x, 0, n.z);
    this.state = 'wander';
    this.cooldown = 25;      // первые 25 сек не пристаёт
    this.item = null;        // утащенный предмет
    this.timer = 0; this.repath = 0; this.t = 0;
    this.path = null;
    this.lastQ = -1;
  }

  squeak(sad = false) {
    if (sad) this.audio.sadSqueak({ x: this.pos.x, y: 0.4, z: this.pos.z });
    else this.audio.squeak({ x: this.pos.x, y: 0.4, z: this.pos.z });
  }

  question() {
    let k; do { k = (Math.random() * HAMSTER_QS.length) | 0; } while (k === this.lastQ);
    this.lastQ = k;
    const [q, right, wrong] = HAMSTER_QS[k];
    const order = Math.random() < 0.5 ? [right, wrong] : [wrong, right];
    return { prompt: 'Пи-пи! Ответь на вопрос — или отдай что-нибудь!', word: q, options: order, correct: order.indexOf(right) };
  }

  // events: 'notice' (шум для Verity), 'talk' (начать разговор)
  update(dt, player, canPester) {
    this.t += dt;
    this.cooldown -= dt;
    this.repath -= dt;
    let speed = 0, ev = null;
    const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);

    if (this.state === 'wander') {
      speed = 1.6;
      if (!this.path || this.follow(dt, speed)) { const n = this.randomCorridorTarget(); this.goTo(n.x, n.z); }
      const inCorr = this.level.regionAt(player.pos.x, player.pos.z) === R_CORR;
      if (canPester && this.cooldown <= 0 && !this.item && inCorr && pd < 9
        && lineClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z, this.level.wallBoxes, 0.05)) {
        this.state = 'approach'; this.timer = 12; this.path = null;
        this.squeak(); ev = 'notice';
      }
    } else if (this.state === 'approach') {
      speed = 4.6;
      this.timer -= dt;
      const inCorr = this.level.regionAt(player.pos.x, player.pos.z) === R_CORR;
      if (!canPester || this.timer <= 0 || !inCorr) { this.state = 'wander'; this.cooldown = 20; this.path = null; }
      else if (pd < 1.5) { this.state = 'talk'; this.cooldown = 60; ev = 'talk'; this.squeak(); }
      else if (this.clearTo(player.pos.x, player.pos.z, 0.2)) { this.moveDirect(player.pos.x, player.pos.z, dt, speed); this.path = null; }
      else {
        if (!this.path || this.repath <= 0) { this.goTo(player.pos.x, player.pos.z); this.repath = 0.7; }
        this.follow(dt, speed);
      }
    } else if (this.state === 'talk') {
      this.turnTo(player.pos.x - this.pos.x, player.pos.z - this.pos.z, dt);
    } else if (this.state === 'flee') {
      speed = 4.3;
      this.timer -= dt;
      if (!this.path || this.repath <= 0 || this.follow(dt, speed)) {
        // точка подальше от игрока
        const c = this.nav.nodes.filter(n => n.room < 0 && n.x < 57);
        let best = null, bs = -Infinity;
        for (let i = 0; i < 25; i++) {
          const n = c[(Math.random() * c.length) | 0];
          const dh = Math.hypot(n.x - this.pos.x, n.z - this.pos.z);
          if (dh < 5 || dh > 20) continue;
          const s = Math.hypot(n.x - player.pos.x, n.z - player.pos.z) - dh * 0.3;
          if (s > bs) { bs = s; best = n; }
        }
        if (best) this.goTo(best.x, best.z);
        this.repath = 1.5;
      }
      if (this.timer <= 0) { this.state = 'wander'; this.path = null; }
    } else if (this.state === 'sulk') {
      speed = 2.2;
      this.timer -= dt;
      if (!this.path || this.follow(dt, speed)) { const n = this.randomCorridorTarget(10, 30); this.goTo(n.x, n.z); }
      if (this.timer <= 0) this.state = 'wander';
    }

    // модель
    const m = this.model;
    m.position.set(this.pos.x, Math.abs(Math.sin(this.t * (speed > 3 ? 16 : 9))) * (speed > 0 ? 0.05 : 0.01), this.pos.z);
    m.rotation.y = this.yaw;
    const u = m.userData;
    u.hand.rotation.z = this.state === 'talk' ? Math.sin(this.t * 8) * 0.4 : 0;
    u.feet[0].position.z = speed ? Math.sin(this.t * 14) * 0.05 : 0;
    u.feet[1].position.z = speed ? -Math.sin(this.t * 14) * 0.05 : 0;
    return ev;
  }

  answered(ok, stealable) {
    if (ok) { this.state = 'sulk'; this.timer = 10; this.path = null; return 'seed'; }
    if (!stealable) { this.squeak(true); this.state = 'sulk'; this.timer = 10; this.path = null; return 'sad'; }
    this.squeak(); this.state = 'flee'; this.timer = 25; this.path = null; this.repath = 0;
    return 'steal';
  }
}

// ================= МЕМНЫЙ ЧЕЛИК =================
function memeFaceTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d9a27c'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#3a2416';
  g.fillRect(14, 18, 14, 3); g.save(); g.translate(36, 17); g.rotate(-0.25); g.fillRect(0, 0, 14, 3); g.restore(); // бровь поднята
  g.fillStyle = '#2a1a10'; g.fillRect(17, 25, 7, 3); g.fillRect(39, 24, 7, 3);           // прищур
  g.fillStyle = '#b0785a'; g.fillRect(30, 30, 4, 10);                                     // нос
  g.strokeStyle = '#5a2a20'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(18, 46); g.quadraticCurveTo(34, 52, 48, 40); g.stroke();       // ухмылка
  g.strokeStyle = '#a06a4e'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(14, 36); g.lineTo(18, 46); g.moveTo(52, 34); g.lineTo(48, 40); g.stroke();
  return toTexture(c, { repeat: false, smooth: true });
}

function buildMemeGuy() {
  const root = new THREE.Group();
  const skin = 0xd9a27c, red = 0xc23a32, pants = 0x222222, K = 0x111111;
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(0.1 * s, 0.9, 0);
    hip.add(new THREE.Mesh(merge([
      part(cyl, pants, 0, -0.43, 0, 0, 0, 0, 0.075, 0.86, 0.075),
      part(box, 0xf2f2f2, 0, -0.86, 0.05, 0, 0, 0, 0.12, 0.07, 0.26),
      part(box, s > 0 ? K : 0xc8302a, 0, -0.84, 0.05, 0, 0, 0, 0.125, 0.03, 0.18),
    ]), vc()));
    root.add(hip); legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(0.23 * s, 1.43, 0); sh.rotation.z = 0.12 * s;
    sh.add(new THREE.Mesh(merge([
      part(cyl, red, 0, -0.1, 0, 0, 0, 0, 0.07, 0.22, 0.07),
      part(cyl, skin, 0, -0.38, 0, 0, 0, 0, 0.045, 0.4, 0.045),
      part(sph, skin, 0, -0.6, 0, 0, 0, 0, 0.05, 0.07, 0.035),
    ]), vc()));
    root.add(sh); arms.push(sh);
  }
  root.add(new THREE.Mesh(merge([
    part(box, red, 0, 1.2, 0, 0, 0, 0, 0.42, 0.55, 0.24),         // футболка
    part(box, pants, 0, 0.9, 0, 0, 0, 0, 0.36, 0.14, 0.22),       // пояс штанов
    part(cyl, skin, 0, 1.53, 0, 0, 0, 0, 0.05, 0.1, 0.05),        // шея
    part(box, K, -0.14, 1.05, -0.15, 0, 0, 0, 0.12, 0.3, 0.06),   // рация на поясе
  ]), vc()));
  const head = new THREE.Group(); head.position.y = 1.68; root.add(head);
  head.add(new THREE.Mesh(merge([part(sph, skin, 0, 0, 0, 0, 0, 0, 0.11, 0.135, 0.12)]), vc()));
  const fg = new THREE.SphereGeometry(0.122, 10, 8, Math.PI / 2 - 0.9, 1.8, 0.7, 1.6);
  const face = new THREE.Mesh(fg, lambert({ map: memeFaceTex() }));
  face.scale.set(0.92, 1.1, 1);
  head.add(face);
  head.add(new THREE.Mesh(merge([
    part(sph, K, 0, 0.06, -0.005, 0, 0, 0, 0.12, 0.08, 0.125),   // кепка
    part(box, K, 0, 0.075, 0.15, 0, 0, 0, 0.2, 0.015, 0.12),       // козырёк
    part(cyl, K, -0.12, 0, 0, 0, 0, Math.PI / 2, 0.06, 0.04, 0.06), // наушники
    part(cyl, K, 0.12, 0, 0, 0, 0, Math.PI / 2, 0.06, 0.04, 0.06),
    part(box, K, 0, 0.13, 0, 0, 0, 0, 0.26, 0.02, 0.03),            // дужка
    part(box, K, -0.09, -0.06, 0.08, 0, -0.6, 0, 0.01, 0.01, 0.16), // микрофон
  ]), vc()));
  root.userData = { legs, arms, head };
  return root;
}

export class MemeGuy extends Walker {
  constructor(scene, level, nav, audio) {
    super(level, nav);
    this.audio = audio;
    this.model = buildMemeGuy();
    scene.add(this.model);
    this.reset();
  }
  reset() {
    const n = this.randomCorridorTarget(0, 999);
    this.pos.set(n.x, 0, n.z);
    this.path = null; this.t = 0;
    this.memeTimer = 15 + Math.random() * 15;
  }
  // возвращает 'meme', когда издал звук (шум для Verity)
  update(dt) {
    this.t += dt;
    const speed = 1.4;
    if (!this.path || this.follow(dt, speed)) { const n = this.randomCorridorTarget(); this.goTo(n.x, n.z); }
    const m = this.model, u = m.userData;
    m.position.set(this.pos.x, 0, this.pos.z);
    m.rotation.y = this.yaw;
    const s = Math.sin(this.t * 5);
    u.legs[0].rotation.x = s * 0.45; u.legs[1].rotation.x = -s * 0.45;
    u.arms[0].rotation.x = -s * 0.35; u.arms[1].rotation.x = s * 0.35;
    u.head.rotation.y = Math.sin(this.t * 0.7) * 0.3;
    this.memeTimer -= dt;
    if (this.memeTimer <= 0) {
      this.memeTimer = 15 + Math.random() * 15;
      this.audio.meme({ x: this.pos.x, y: 1.6, z: this.pos.z });
      return 'meme';
    }
    return null;
  }
}
