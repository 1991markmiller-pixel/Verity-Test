// Предметы: энергетик, котик, ручка, тетрадь. Модели, свечение, бросок котика.
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { lambert } from './psx.js';
import { part, merge } from './geo.js';
import { toTexture } from './textures.js';
import { lineClear } from './physics.js';

export const ITEMS = {
  energy: { name: 'энергетик', take: '[E] Взять энергетик', use: '[ЛКМ] Выпить энергетик', icon: ASSETS.images.itemEnergy },
  cat: { name: 'котика', take: '[E] Взять котика', use: '[ЛКМ] Бросить котика', icon: ASSETS.images.itemCat },
  pen: { name: 'ручку', take: '[E] Взять ручку', use: 'Ручка. Нужна для тетради', icon: ASSETS.images.itemPen },
  notebook: { name: 'тетрадь', take: '', use: '[Q] Записать имя в тетрадь', icon: null }, // иконка рисуется сама — без надписи
};

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const sph = new THREE.SphereGeometry(1, 8, 6);
const cone = new THREE.ConeGeometry(1, 1, 4);

// этикетка банки: чёрная, серебряная молния
function canLabelTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, 64, 32);
  for (const ox of [8, 40]) {
    g.fillStyle = '#c8ccd0';
    g.beginPath(); g.moveTo(ox + 9, 4); g.lineTo(ox + 3, 18); g.lineTo(ox + 8, 18); g.lineTo(ox + 5, 29);
    g.lineTo(ox + 14, 13); g.lineTo(ox + 9, 13); g.lineTo(ox + 13, 4); g.closePath(); g.fill();
  }
  g.fillStyle = '#9aa0a6'; g.font = 'bold 6px monospace'; g.fillText('VOLT', 23, 10);
  return toTexture(c, { repeat: false });
}

let canTex = null;
export function buildItemModel(type) {
  const root = new THREE.Group();
  if (type === 'energy') {
    canTex = canTex || canLabelTex();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.15, 10), lambert({ map: canTex }));
    body.position.y = 0.09;
    const caps = new THREE.Mesh(merge([
      part(cyl, 0xb8bcc0, 0, 0.172, 0, 0, 0, 0, 0.04, 0.012, 0.04),
      part(cyl, 0xa0a4a8, 0, 0.012, 0, 0, 0, 0, 0.042, 0.016, 0.042),
    ]), lambert({ vertexColors: true }));
    root.add(body, caps);
  } else if (type === 'cat') {
    // чёрный котик-«буханка» с белой грудкой
    root.add(new THREE.Mesh(merge([
      part(sph, 0x141414, 0, 0.1, 0, 0, 0, 0, 0.13, 0.1, 0.2),           // тело
      part(sph, 0x161616, 0, 0.16, 0.17, 0, 0, 0, 0.085, 0.08, 0.08),     // голова
      part(cone, 0x101010, -0.05, 0.245, 0.17, 0, 0, -0.25, 0.03, 0.05, 0.02), // уши
      part(cone, 0x101010, 0.05, 0.245, 0.17, 0, 0, 0.25, 0.03, 0.05, 0.02),
      part(sph, 0xeeeeee, 0, 0.1, 0.17, 0, 0, 0, 0.06, 0.07, 0.05),      // белая грудка
      part(sph, 0xeeeeee, 0, 0.135, 0.235, 0, 0, 0, 0.03, 0.02, 0.02),   // мордочка
      part(box, 0xd8c040, -0.03, 0.18, 0.245, 0, 0, 0, 0.018, 0.012, 0.01), // глаза
      part(box, 0xd8c040, 0.03, 0.18, 0.245, 0, 0, 0, 0.018, 0.012, 0.01),
      part(cyl, 0x141414, 0.1, 0.04, -0.12, 0.4, 0, 1.2, 0.02, 0.18, 0.02), // хвост
    ]), lambert({ vertexColors: true })));
  } else if (type === 'pen') {
    root.scale.setScalar(1.7); // покрупнее, чтобы было видно
    root.add(new THREE.Mesh(merge([
      part(cyl, 0x0c0c0c, 0, 0.02, 0, 0, 0, Math.PI / 2, 0.012, 0.15, 0.012),
      part(cone, 0xc0c4c8, -0.09, 0.02, 0, 0, 0, Math.PI / 2, 0.012, 0.03, 0.012),
      part(cyl, 0xc0c4c8, 0.02, 0.02, 0, 0, 0, Math.PI / 2, 0.0135, 0.012, 0.0135),
      part(cyl, 0xc0c4c8, 0.08, 0.02, 0, 0, 0, Math.PI / 2, 0.01, 0.02, 0.01),
      part(box, 0xc0c4c8, 0.05, 0.034, 0, 0, 0, 0, 0.05, 0.004, 0.006),
    ]), lambert({ vertexColors: true })));
  } else if (type === 'notebook') {
    // чёрная тетрадь без надписей
    root.add(new THREE.Mesh(merge([
      part(box, 0x0e0e0e, 0, 0.02, 0, 0, 0, 0, 0.17, 0.035, 0.24),
      part(box, 0xd8d0b0, 0.005, 0.02, 0, 0, 0, 0, 0.165, 0.027, 0.232),
    ]), lambert({ vertexColors: true })));
  }
  return root;
}

// мягкое свечение-ореол, чтобы предмет было видно
let haloMat = null;
function halo() {
  if (!haloMat) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,240,170,0.9)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
  }
  const s = new THREE.Sprite(haloMat);
  s.scale.set(0.55, 0.55, 1);
  return s;
}

// Предметы, лежащие в кабинетах
export class WorldItems {
  constructor() { this.list = []; }

  clear() {
    for (const it of this.list) it.parent.remove(it.obj);
    this.list = [];
  }

  spawn(type, room, x, y, z) {
    const obj = new THREE.Group();
    const model = buildItemModel(type);
    if (type === 'cat') model.rotation.y = Math.random() * Math.PI * 2;
    obj.add(model);
    const h = halo(); h.position.y = 0.1; obj.add(h);
    obj.position.set(x, y, z);
    room.group.add(obj);
    this.list.push({ type, obj, model, parent: room.group, room, x, y, z, phase: Math.random() * 6 });
  }

  remove(it) {
    it.parent.remove(it.obj);
    this.list.splice(this.list.indexOf(it), 1);
  }

  update(t) {
    for (const it of this.list) {
      if (!it.parent.visible) continue;
      it.model.position.y = 0.02 + Math.sin(t * 2 + it.phase) * 0.02;
      if (it.type !== 'cat') it.model.rotation.y = t * 0.8 + it.phase;
    }
  }
}

// Брошенный котик
export class ThrownCat {
  constructor(scene, from, dir) {
    this.scene = scene;
    this.obj = buildItemModel('cat');
    this.obj.scale.setScalar(1.5);
    this.pos = from.clone();
    this.vel = new THREE.Vector3(dir.x * 11, dir.y * 11 + 2, dir.z * 11);
    this.state = 'fly';
    this.t = 0;
    this.obj.position.copy(this.pos);
    scene.add(this.obj);
  }

  // возвращает 'hit' (попал в Verity), 'miss' или null
  update(dt, level, verity) {
    this.t += dt;
    if (this.state === 'fly') {
      const ox = this.pos.x, oz = this.pos.z;
      this.vel.y -= 9.8 * dt;
      this.pos.addScaledVector(this.vel, dt);
      this.obj.rotation.x += dt * 9;
      this.obj.position.copy(this.pos);
      if (verity.phase === 'evil') {
        const d = Math.hypot(this.pos.x - verity.pos.x, this.pos.z - verity.pos.z);
        if (d < 0.6 && this.pos.y < 2.8) { this.startRun(); return 'hit'; }
      }
      // стены и закрытые двери; парты — только если котик летит низко
      const blocked = !lineClear(ox, oz, this.pos.x, this.pos.z, level.wallBoxes, 0.05)
        || level.doors.some(d => !d.box.off && !lineClear(ox, oz, this.pos.x, this.pos.z, [d.box], 0.02))
        || (this.pos.y < 0.85 && !lineClear(ox, oz, this.pos.x, this.pos.z, level.furnBoxes, 0.02));
      if (blocked || this.pos.y < 0.1 || this.t > 2.5) {
        if (blocked) { this.pos.x = ox; this.pos.z = oz; }
        this.startRun();
        return 'miss';
      }
      return null;
    }
    // убегает прочь и исчезает
    const step = 4 * dt;
    const nx = this.pos.x + this.runDir.x * step, nz = this.pos.z + this.runDir.z * step;
    if (lineClear(this.pos.x, this.pos.z, nx, nz, level.colliders, 0.1)) { this.pos.x = nx; this.pos.z = nz; }
    else this.runDir = { x: -this.runDir.z, z: this.runDir.x };
    this.pos.y = Math.abs(Math.sin(this.t * 14)) * 0.06;
    this.obj.position.copy(this.pos);
    this.obj.rotation.set(0, Math.atan2(this.runDir.x, this.runDir.z), 0);
    const k = Math.max(0, 1 - (this.t - this.runStart) / 2.2);
    this.obj.scale.setScalar(1.5 * k + 0.001);
    if (k <= 0) { this.scene.remove(this.obj); this.done = true; }
    return null;
  }

  startRun() {
    this.state = 'run';
    this.runStart = this.t;
    const a = Math.atan2(this.vel.x, this.vel.z) + Math.PI + (Math.random() - 0.5) * 1.5;
    this.runDir = { x: Math.sin(a), z: Math.cos(a) };
    this.pos.y = 0;
  }
}

// Иконка тетради для инвентаря (своя, без надписей)
export function notebookIcon() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#0c0c0c'; g.fillRect(18, 8, 30, 48);
  g.fillStyle = '#d8d0b0'; g.fillRect(48, 10, 3, 44);
  g.fillStyle = '#1e1e1e'; g.fillRect(18, 8, 4, 48);
  return c.toDataURL();
}
