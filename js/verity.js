// Verity: добрая фаза (стоит в холле) и злая фаза (охотится).
import * as THREE from 'three';
import { CFG } from './config.js';
import { VERITY_HOME } from './map.js';
import { lineClear } from './physics.js';
import { buildGoodVerity, buildEvilVerity, animateEvil } from './characters.js';

export class Verity {
  constructor(scene, level, nav, audio) {
    this.level = level; this.nav = nav; this.audio = audio;
    this.good = buildGoodVerity();
    this.good.scale.setScalar(CFG.GOOD_SCALE);
    this.evil = buildEvilVerity();
    scene.add(this.good, this.evil);
    this.pos = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.phase = 'good';
    this.pos.set(VERITY_HOME.x, 0, VERITY_HOME.z);
    this.yaw = Math.PI / 2;
    this.good.visible = true;
    this.evil.visible = false;
    this.good.position.copy(this.pos);
    this.mistakes = 0;
    this.path = null; this.pathIdx = 0;
    this.lastKnown = null;
    this.senseTimer = CFG.SENSE_MAX;
    this.search = null;
    this.repathCd = 0;
    this.needRepath = false;
    this.doorTimer = 0; this.doorWaiting = null;
    this.stunned = 0;
    this.wandering = false;
    this.seesPlayer = false;
    this.lastStepSign = 1;
    this.squash = 1;
    this.frozen = false;
    this.sight = CFG.SIGHT_DIST;
  }

  get speed() {
    const k = Math.min(this.mistakes, CFG.MISTAKES_CAP) / CFG.MISTAKES_CAP;
    return CFG.VERITY_SPEED_MIN + (CFG.VERITY_SPEED_MAX - CFG.VERITY_SPEED_MIN) * k;
  }
  get senseInterval() {
    const k = Math.min(this.mistakes, CFG.MISTAKES_CAP) / CFG.MISTAKES_CAP;
    return CFG.SENSE_MAX - (CFG.SENSE_MAX - CFG.SENSE_MIN) * k;
  }
  get senseRadius() {
    const k = Math.min(this.mistakes, CFG.MISTAKES_CAP) / CFG.MISTAKES_CAP;
    return CFG.SENSE_R_MAX - (CFG.SENSE_R_MAX - CFG.SENSE_R_MIN) * k;
  }

  // «Чутьё»: Verity узнаёт не точное место игрока, а район вокруг него
  // и идёт в случайную точку этого района, потом обыскивает его.
  senseArea(p) {
    const r = this.senseRadius;
    const near = this.nav.nodes.filter(n => Math.hypot(n.x - p.x, n.z - p.z) <= r);
    const n = near.length ? near[(Math.random() * near.length) | 0] : null;
    this.search = { x: p.x, z: p.z, r, t: CFG.SEARCH_TIME };
    this.setTarget(n ? { x: n.x, z: n.z } : p);
  }

  addMistake() {
    this.mistakes++;
    // «чутче»: следующее обновление позиции приходит раньше
    this.senseTimer = Math.min(this.senseTimer, this.senseInterval);
  }

  // Превращение: игрок этого не видит. Злая Verity появляется в холле.
  becomeEvil(playerPos) {
    this.phase = 'evil';
    this.good.visible = false;
    this.evil.visible = true;
    this.pos.set(VERITY_HOME.x, 0, VERITY_HOME.z);
    this.evil.position.copy(this.pos);
    this.senseArea(playerPos);
    this.senseTimer = this.senseInterval;
  }

  setTarget(p) {
    this.lastKnown = { x: p.x, z: p.z };
    this.searching = false;
    this.wandering = false;
    this.needRepath = true;
  }

  // Шум: если Verity в радиусе — идёт к источнику
  hear(pos, radius) {
    if (this.phase !== 'evil') return false;
    if (Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) > radius) return false;
    this.setTarget(pos);
    this.search = { x: pos.x, z: pos.z, r: 3, t: CFG.SEARCH_TIME };
    return true;
  }

  blockers() { return this.level.colliders; }

  canSee(p, dist) {
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (d > dist) return false;
    return lineClear(this.pos.x, this.pos.z, p.x, p.z, this.level.wallBoxes, 0.02)
      && lineClear(this.pos.x, this.pos.z, p.x, p.z, this.doorBoxes || (this.doorBoxes = this.level.doors.map(d => d.box)), 0);
  }

  repath() {
    if (!this.lastKnown) return;
    const s = this.nav.nearest(this.pos.x, this.pos.z);
    const g = this.nav.nearest(this.lastKnown.x, this.lastKnown.z);
    const p = this.nav.path(s.id, g.id);
    // если до первой точки нет прямой видимости — начинаем с ближайшей
    this.path = p ? [{ node: s, door: null }, ...p] : null;
    this.pathIdx = 0;
    this.needRepath = false;
    this.repathCd = CFG.REPATH_MIN;
  }

  pickWander() {
    // пока не кончилось время обыска — ходит по точкам подсказанного района
    const s = this.search && this.search.t > 0 ? this.search : null;
    let near = s ? this.nav.nodes.filter(n => Math.hypot(n.x - s.x, n.z - s.z) <= s.r + 1.5
      && Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 1.5) : [];
    const searching = near.length > 0;
    if (!searching) near = this.nav.nodes.filter(n => {
      const d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z);
      return d > 4 && d < 14;
    });
    if (!near.length) return;
    const n = near[(Math.random() * near.length) | 0];
    this.lastKnown = { x: n.x, z: n.z };
    this.wandering = !searching;
    this.searching = searching;
    this.needRepath = true;
  }

  // Основное обновление. Возвращает 'caught', если поймала игрока.
  update(dt, player, t) {
    if (this.phase === 'good') {
      // стоит на месте, слегка покачивается и смотрит на игрока
      this.good.position.y = Math.abs(Math.sin(t * 2)) * 0.06;
      const want = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      this.good.rotation.y = lerpAngle(this.good.rotation.y, want, Math.min(1, dt * 2));
      return null;
    }
    if (this.frozen) return null;

    let moveSpeed = 0;
    // «чутьё»: позиция игрока с задержкой
    this.senseTimer -= dt;
    if (this.senseTimer <= 0) {
      this.senseTimer = this.senseInterval;
      const h = player.hidden;
      if (h && h.seen) this.setTarget(h.front);   // видела, куда ты спрятался
      else this.senseArea(player.pos);
    }
    if (this.search) this.search.t -= dt;
    this.repathCd -= dt;

    if (this.stunned > 0) {
      this.stunned -= dt;
    } else if (this.doorTimer > 0) {
      // открывает дверь
      this.doorTimer -= dt;
    } else {
      // видит игрока рядом — идёт прямо на него
      this.seesPlayer = !player.hidden && this.canSee(player.pos, this.sight);
      if (this.seesPlayer) {
        this.lastKnown = { x: player.pos.x, z: player.pos.z };
        this.wandering = false; this.searching = false;
        // потеряет из виду — обыщет место, где видела в последний раз
        this.search = { x: player.pos.x, z: player.pos.z, r: 4, t: CFG.SEARCH_TIME };
      }
      const direct = this.seesPlayer && lineClear(this.pos.x, this.pos.z, player.pos.x, player.pos.z, this.level.colliders, 0.25);
      let tx = null, tz = null;
      if (direct) {
        tx = player.pos.x; tz = player.pos.z;
        this.needRepath = true;
      } else {
        if (this.needRepath && this.repathCd <= 0) this.repath();
        if (this.path && this.pathIdx < this.path.length) {
          const step = this.path[this.pathIdx];
          // дверь на пути закрыта — открыть (≈1 сек, громкий скрип)
          if (step.door && !step.door.isOpen) {
            this.level.setDoor(step.door, true, 0.6);
            this.audio.doorCreak({ x: step.door.x, y: 1.2, z: step.door.z }, true);
            this.doorTimer = CFG.DOOR_OPEN_TIME;
          }
          tx = step.node.x; tz = step.node.z;
          if (Math.hypot(tx - this.pos.x, tz - this.pos.z) < 0.35) this.pathIdx++;
        } else if (this.lastKnown) {
          // последний отрезок — прямо к точке, если видно
          const lk = this.lastKnown;
          const d = Math.hypot(lk.x - this.pos.x, lk.z - this.pos.z);
          if (d > 0.4 && lineClear(this.pos.x, this.pos.z, lk.x, lk.z, this.level.colliders, 0.2)) { tx = lk.x; tz = lk.z; }
          else this.pickWander();
        } else this.pickWander();
      }
      if (tx !== null && this.doorTimer <= 0) {
        const dx = tx - this.pos.x, dz = tz - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01) {
          const sp = this.wandering ? this.speed * 0.6 : this.searching ? this.speed * 0.8 : this.speed;
          const st = Math.min(d, sp * dt);
          this.pos.x += dx / d * st; this.pos.z += dz / d * st;
          moveSpeed = sp;
          this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        }
      }
    }

    // модель: позиция, походка, пригибается в дверях
    this.evil.position.set(this.pos.x, 0, this.pos.z);
    this.evil.rotation.y = this.yaw;
    let nearDoor = false;
    for (const d of this.level.doors) if (Math.hypot(d.x - this.pos.x, d.z - this.pos.z) < 1.3) { nearDoor = true; break; }
    this.squash += ((nearDoor ? 0.8 : 1) - this.squash) * Math.min(1, dt * 6);
    this.evil.scale.set(1, this.squash, 1);
    const s = animateEvil(this.evil, dt, moveSpeed);
    if (this.stunned > 0) this.evil.userData.head.rotation.y = Math.sin(t * 25) * 0.35; // оглушена котиком
    else this.evil.userData.head.rotation.y = 0;
    if (moveSpeed > 0 && Math.sign(s) !== this.lastStepSign) {
      this.lastStepSign = Math.sign(s);
      this.audio.verityStep({ x: this.pos.x, y: 0.2, z: this.pos.z });
    }

    // поймала?
    const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    if (player.hidden) {
      // в шкафчике: вытаскивает, только если видела, как игрок туда залез
      const h = player.hidden;
      if (h.seen && this.stunned <= 0 && Math.hypot(h.front.x - this.pos.x, h.front.z - this.pos.z) < CFG.LOCKER_CATCH) return 'caught';
      return null;
    }
    if (pd < CFG.CATCH_DIST && this.stunned <= 0 && this.canSee(player.pos, CFG.CATCH_DIST + 0.1)) return 'caught';
    return null;
  }

  headWorld(out) {
    return this.evil.userData.head.getWorldPosition(out);
  }
}

export function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
