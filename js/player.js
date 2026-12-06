// Игрок: ходьба, бег, выносливость, столкновения.
import * as THREE from 'three';
import { CFG } from './config.js';
import { START_POS } from './map.js';
import { collideCircle } from './physics.js';

export class Player {
  constructor(camera, level, audio) {
    this.camera = camera; this.level = level; this.audio = audio;
    this.pos = new THREE.Vector3();
    camera.rotation.order = 'YXZ';
    this.reset();
  }

  reset() {
    this.pos.set(START_POS.x, 0, START_POS.z);
    this.yaw = START_POS.yaw; this.pitch = 0;
    this.stamina = 100;
    this.runLocked = false;
    this.tiredTimer = 0;
    this.boost = 0;          // бесконечная выносливость (энергетик, Версия 2)
    this.running = false;
    this.moving = false;
    this.stepDist = 0;
    this.bob = 0;
    this.eye = CFG.EYE;
    this.seated = null;      // { lookX, lookY, lookZ } — сидит за компьютером
    this.events = [];        // 'tired' — для интерфейса
  }

  look(dx, dy, sens) {
    if (this.seated) return;
    const k = 0.0022 * sens;
    this.yaw -= dx * k;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k));
  }

  update(dt, keys, enabled) {
    let mx = 0, mz = 0;
    if (enabled && !this.seated) {
      if (keys.KeyW) mz += 1;
      if (keys.KeyS) mz -= 1;
      if (keys.KeyD) mx += 1;
      if (keys.KeyA) mx -= 1;
    }
    this.moving = mx !== 0 || mz !== 0;
    const wantRun = enabled && this.moving && (keys.ShiftLeft || keys.ShiftRight) && mz >= 0;

    // ---- выносливость ----
    if (this.boost > 0) {
      this.boost -= dt;
      this.stamina = 100; this.runLocked = false;
    }
    this.running = wantRun && !this.runLocked && this.tiredTimer <= 0;
    if (this.running) {
      if (this.boost <= 0) this.stamina -= CFG.STAM_DRAIN * dt;
      if (this.stamina <= 0) {
        this.stamina = 0; this.running = false;
        this.runLocked = true; this.tiredTimer = CFG.TIRED_TIME;
        this.events.push('tired');
        this.audio.breath();
      }
    } else {
      const regen = this.moving ? CFG.STAM_REGEN_WALK : CFG.STAM_REGEN_STAND;
      this.stamina = Math.min(100, this.stamina + regen * dt);
    }
    if (this.runLocked && this.stamina >= CFG.STAM_UNLOCK) this.runLocked = false;
    if (this.tiredTimer > 0) this.tiredTimer -= dt;

    // ---- движение ----
    let speed = this.tiredTimer > 0 ? CFG.TIRED_WALK : (this.running ? CFG.RUN : CFG.WALK);
    if (this.moving) {
      const len = Math.hypot(mx, mz);
      mx /= len; mz /= len;
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      // вперёд = (-sin, -cos), вправо = (cos, -sin)
      const vx = (-sin * mz + cos * mx) * speed;
      const vz = (-cos * mz - sin * mx) * speed;
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += vx * dt; this.pos.z += vz * dt;
      collideCircle(this.pos, CFG.PLAYER_R, this.level.colliders);
      const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
      this.stepDist += moved;
      this.bob += moved * (this.running ? 2.2 : 2.6);
      if (this.stepDist > (this.running ? 0.85 : 0.7)) { this.stepDist = 0; this.audio.step(this.running); }
    }

    // ---- камера ----
    const targetEye = this.seated && this.seated.sit !== false ? CFG.SIT_EYE : CFG.EYE;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 6);
    const bobY = this.moving ? Math.sin(this.bob) * (this.running ? 0.05 : 0.03) : 0;
    this.camera.position.set(this.pos.x, this.eye + bobY, this.pos.z);
    if (this.seated) {
      // плавно поворачиваемся к монитору
      const s = this.seated;
      const dx = s.lookX - this.pos.x, dz = s.lookZ - this.pos.z;
      const wantYaw = Math.atan2(-dx, -dz);
      const wantPitch = Math.atan2(s.lookY - this.eye, Math.hypot(dx, dz));
      let d = wantYaw - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 8);
      this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 8);
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
}
