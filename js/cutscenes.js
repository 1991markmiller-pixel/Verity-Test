// Катсцены концовок на движке игры: камера по сценарию, простые анимации, частицы.
// Каждая концовка — функция времени t (секунды). События «один раз» — через at().
import * as THREE from 'three';
import { lambert, basic } from './psx.js';
import { lineClear } from './physics.js';
import { animateEvil } from './characters.js';
import { buildItemModel } from './items.js';
import { toTexture, rng } from './textures.js';
import * as CM from './cutmodels.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, t) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const lin = (a, b, t) => clamp01((t - a) / (b - a));
const angLerp = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const faceY = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz); // поворот модели (смотрит в +z) на точку
const $ = (id) => document.getElementById(id);

// путь из точек [x, z] — позиция по пройденному расстоянию
function makePath(pts) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(L); total += L;
  }
  return {
    total,
    at(s) {
      s = Math.max(0, Math.min(total, s));
      for (let i = 0; i < seg.length; i++) {
        if (s <= seg[i] || i === seg.length - 1) {
          const k = seg[i] ? s / seg[i] : 0, a = pts[i], b = pts[i + 1];
          return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dx: (b[0] - a[0]) / (seg[i] || 1), dz: (b[1] - a[1]) / (seg[i] || 1) };
        }
        s -= seg[i];
      }
      return null;
    },
  };
}

export const ENDING_TITLES = { good: 'ХОРОШАЯ КОНЦОВКА', bad: 'ПЛОХАЯ КОНЦОВКА', secret: 'СЕКРЕТНАЯ КОНЦОВКА' };

export class Cutscenes {
  // ctx: { scene, camera, level, nav, verity, audio, player, plight, setLights, hideNpcs(bool) }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.active = null;
    this.renderScene = null;
    this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3();
    // запоминаем исходную позу злой Verity, чтобы вернуть всё после катсцены
    this.evilSnap = [];
    this.verity.evil.traverse(o => this.evilSnap.push([o, o.position.clone(), o.rotation.clone(), o.visible]));
    const head = this.verity.evil.userData.head;
    this.faceMesh = head.children[1];
    this.faceMap = this.faceMesh.material.map;
  }

  // ---------- общее ----------
  start(kind) {
    this.kind = kind;
    this.t = 0;
    this.events = [];
    this.objs = [];        // что убрать из сцены после
    this.updaters = [];
    this.shakeAmt = 0;
    this.renderScene = null;
    this.active = true;
    const ev = this.verity.evil;
    ev.visible = true; this.verity.good.visible = false;
    ev.rotation.order = 'YXZ';
    this.camera.fov = 72; this.camera.updateProjectionMatrix();
    this.bars(true); this.black(0); this.flash(0);
    for (const n of ['goodHelicopter', 'goodExplosion', 'badDoorBreak']) this.audio.ensure(n);
    this.sparks = this.particles(400, { size: 0.06, color: 0xffd080, gravity: 6, drag: 1 });
    if (kind === 'good') this.setupGood();
    else if (kind === 'bad') this.setupBad();
    else this.setupSecret();
    this.length = { good: 37, bad: 31.5, secret: 34.6 }[kind];
  }

  at(t, fn) { this.events.push({ t, fn }); }
  add(obj, scene = this.scene) { scene.add(obj); this.objs.push([obj, scene]); return obj; }
  particles(max, opts, scene = this.scene) { const p = new CM.Particles(max, opts); this.add(p.points, scene); this.updaters.push(p); return p; }
  bars(on) { $('bars').classList.toggle('on', on); }
  black(v) { $('black').style.opacity = v; }
  flash(v) { $('flash').style.opacity = v; }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  cam(px, py, pz, lx, ly, lz, roll = 0) {
    const c = this.camera, s = this.shakeAmt;
    c.position.set(px + (Math.random() - 0.5) * s, py + (Math.random() - 0.5) * s, pz + (Math.random() - 0.5) * s);
    c.up.set(0, 1, 0);
    c.lookAt(lx, ly, lz);
    if (roll) c.rotateZ(roll);
  }
  fov(f) { if (Math.abs(this.camera.fov - f) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); } }

  // вызывается каждый кадр; вернёт 'done', когда пора показать экран концовки
  update(dt) {
    if (!this.active) return null;
    this.t += dt;
    const t = this.t;
    for (const e of this.events) if (!e.done && t >= e.t) { e.done = true; e.fn(); }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 0.6);
    for (const u of this.updaters) u.update(dt);
    if (this.kind === 'good') this.good(t, dt);
    else if (this.kind === 'bad') this.bad(t, dt);
    else this.secret(t, dt);
    if (!this.renderScene) {
      this.level.updateDoors(dt);
      this.level.updateRoomVisibility(this.camera.position.x, this.camera.position.z);
      this.plight.position.set(this.camera.position.x, Math.max(1.2, this.camera.position.y + 0.8), this.camera.position.z);
    }
    if (t >= this.length) return 'done';
    return null;
  }

  // убрать всё, что добавили, и вернуть мир как был
  cleanup() {
    if (!this.active && !this.objs) return;
    this.active = null;
    for (const [o, s] of this.objs || []) s.remove(o);
    this.objs = [];
    this.updaters = [];
    if (this.nb) { this.camera.remove(this.nb.root); this.nb = null; }
    for (const [o, p, r, v] of this.evilSnap) { o.position.copy(p); o.rotation.copy(r); o.visible = v; }
    this.verity.evil.rotation.order = 'XYZ';
    this.verity.evil.rotation.set(0, 0, 0);
    this.verity.evil.scale.set(1, 1, 1);
    this.faceMesh.material.map = this.faceMap; this.faceMesh.material.needsUpdate = true;
    const d = this.level.escapeDoor;
    if (this.doorHome) { d.pivot.position.copy(this.doorHome); d.pivot.visible = true; this.doorHome = null; }
    if (this.lampSaved) {
      const m = this.level.lampMesh;
      for (const [i, mat] of this.lampSaved) m.setMatrixAt(i, mat);
      m.instanceMatrix.needsUpdate = true;
      this.lampSaved = null;
    }
    this.renderScene = null;
    this.camera.fov = 72; this.camera.far = 40; this.camera.updateProjectionMatrix();
    this.camera.up.set(0, 1, 0);
    this.hideNpcs(false);
    this.bars(false); this.flash(0);
    this.setLights(1);
  }

  // ============================================================
  //  ХОРОШАЯ КОНЦОВКА
  // ============================================================
  setupGood() {
    const A = this.audio, ev = this.verity.evil;
    this.hideNpcs(true);
    ev.position.set(50.5, 0, 25.3); ev.rotation.set(0, Math.PI / 2, 0);
    // Джаггернаут ждёт за дверью
    const J = this.jug = this.add(CM.buildJuggernaut());
    J.position.set(58.5, 0, 25.75); J.rotation.y = -Math.PI / 2; J.visible = false;
    this.escLight = this.add(new THREE.PointLight(0xfff2dc, 0, 14, 1.2)); this.escLight.position.set(60, 2.6, 26);
    this.muzzle = this.add(new THREE.PointLight(0xffc070, 0, 8, 1.5));
    // «выход на улицу» в дальней стене комнаты ESCAPE
    const ext = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.3), basic({ map: nightDoorTex(), fog: false })));
    ext.position.set(62.84, 1.15, 23.3); ext.rotation.y = -Math.PI / 2;
    const frame = this.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.45, 2.0), lambert({ color: 0x2a2a2a })));
    frame.position.set(62.93, 1.2, 23.3);
    this.jugSpin = 0;
    // шаги Verity за спиной
    for (let s = 0.2; s < 2.6; s += 0.5) this.at(s, () => A.verityStep({ x: ev.position.x, y: 0.5, z: ev.position.z }));
    this.at(2.6, () => A.whoosh());
    this.at(3.25, () => { A.thud(0.9); this.shake(0.25); this.flash(0.35); setTimeout(() => this.flash(0), 80); });
    this.at(4.1, () => { A.thud(0.5); this.shake(0.1); });
    this.at(5.0, () => A.breath && A.breath());
    this.at(7.0, () => A.thud(0.45, { x: 58.5, y: 1, z: 25.75 }));
    this.at(7.55, () => A.thud(0.6, { x: 58.5, y: 1, z: 25.75 }));
    this.at(8.0, () => {
      this.level.setDoor(this.level.escapeDoor, true, 5);
      A.doorBreak(); this.shake(0.3);
      J.visible = true;
      this.escLight.intensity = 30;
    });
    this.at(9.0, () => A.spinUp());
    this.at(11.5, () => { this.gunH = A.minigun(3.5); });
    this.at(15.0, () => { if (this.gunH) A.fadeOut(this.gunH, 0.3); });
    this.at(15.2, () => A.whoosh());
    this.at(16.2, () => { A.thud(1, { x: 62.2, y: 1, z: 26.1 }); this.shake(0.15); });
    this.at(17.9, () => { this.gunH = A.minigun(3.6); });
    this.at(23.0, () => { if (this.gunH) A.fadeOut(this.gunH, 1.0); });
    this.runPath = makePath([[55.1, 26.2], [56.3, 25.75], [57.8, 25.3], [59.0, 23.6], [62.3, 23.35]]);
    this.at(24.2, () => this.goOutside());
    this.at(24.3, () => { this.heliH = A.helicopter(); });
    this.at(32.0, () => A.whoosh());
    this.at(33.8, () => this.explode());
  }

  firing(t) {
    const J = this.jug, u = J.userData, ev = this.verity.evil;
    u.flash.visible = Math.random() < 0.6;
    u.flash.material.rotation = Math.random() * 6;
    u.gun.getWorldPosition(this.v1);
    this.muzzle.position.copy(this.v1);
    this.muzzle.intensity = u.flash.visible ? 6 + Math.random() * 6 : 0;
    // искры на Verity
    for (let i = 0; i < 3; i++) {
      const h = 0.9 + Math.random() * 1.4;
      this.sparks.emit(ev.position.x + (Math.random() - 0.5) * 0.3, h, ev.position.z + (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 0.35);
    }
  }

  good(t, dt) {
    const ev = this.verity.evil, u = ev.userData, J = this.jug, ju = J.userData;
    if (this.renderScene) { this.goodOutside(t, dt); return; }
    // --- Verity ---
    let vSpeed = 0;
    const L0 = faceY(55.0, 25.4, 55.1, 26.2); // смотрит на лежащего игрока
    if (t < 2.6) { ev.position.x = lerp(50.5, 54.5, t / 2.6); vSpeed = 1.6; }
    if (t >= 2.6 && t < 3.6) { // замах и удар
      const wind = ss(2.6, 3.15, t), hit = ss(3.15, 3.35, t);
      u.arms[1].shoulder.rotation.x = lerp(-2.8 * wind, -0.5, hit);
      u.arms[1].shoulder.rotation.z = lerp(0.08, 0.5 * wind, 1 - hit);
      u.arms[1].elbow.rotation.x = -0.6 * wind * (1 - hit);
    }
    if (t >= 4.2 && t < 8.3) { // нависает над игроком
      const k = ss(4.2, 6.5, t);
      ev.position.set(lerp(54.5, 55.0, k), 0, lerp(25.3, 25.4, k));
      ev.rotation.y = angLerp(Math.PI / 2, L0, k);
      ev.rotation.x = 0.42 * k;
      u.neck.rotation.x = 0.18 + 0.4 * k;
      u.arms[1].shoulder.rotation.x = lerp(-0.5, -0.7, k);
      u.arms[0].shoulder.rotation.x = -0.7 * k;
      vSpeed = t < 6.5 ? 0.6 : 0;
    }
    if (t >= 8.3 && t < 14) { // поворачивается к двери
      const k = ss(8.3, 9.2, t);
      ev.rotation.y = angLerp(L0, Math.PI / 2, k);
      ev.rotation.x = lerp(0.42, 0.15, k);
      u.neck.rotation.x = lerp(0.58, 0.18, k);
      u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = lerp(-0.7, -0.3, k);
      if (t > 11.5) ev.position.x = 55.0 - Math.random() * 0.05; // её трясёт от попаданий
    }
    if (t >= 14 && t < 15.2) { // бросок к Джаггернауту
      const k = ss(14, 15.0, t);
      ev.position.set(lerp(55.0, 57.9, k), 0, lerp(25.4, 25.75, k));
      ev.rotation.x = 0.35;
      u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = -1.5 * k;
      vSpeed = 4;
    }
    if (t >= 15.2 && t < 17.6) { // швыряет и идёт к нему
      u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = lerp(-1.5, -0.4, ss(15.4, 16.0, t));
      const w = ss(16.2, 17.5, t);
      ev.position.set(lerp(57.9, 60.2, w), 0, lerp(25.75, 25.9, w));
      ev.rotation.x = lerp(0.35, 0.15, w);
      if (t > 16.2) vSpeed = 1.5;
    }
    if (t >= 17.9) { // держит удар
      ev.position.set(60.2 + (Math.random() - 0.5) * 0.06, 0, 25.9);
      ev.rotation.y = faceY(60.2, 25.9, 62.0, 26.1);
      u.arms[0].shoulder.rotation.x = -1.2 + Math.sin(t * 7) * 0.2;
      u.arms[1].shoulder.rotation.x = -0.9 + Math.sin(t * 6) * 0.2;
      ev.rotation.x = -0.15;
    }
    if (vSpeed > 0) animateEvil(ev, dt, vSpeed);
    // --- Джаггернаут ---
    if (J.visible) {
      if (t >= 9 && t < 15) this.jugSpin = Math.min(30, this.jugSpin + dt * 12);
      else if (t >= 15 && t < 17.4) this.jugSpin = Math.max(0, this.jugSpin - dt * 20);
      else if (t >= 17.4 && t < 22.5) this.jugSpin = 30;
      ju.barrels.rotation.z += this.jugSpin * dt;
      const fire = (t >= 11.5 && t < 15) || (t >= 17.9 && t < 22.8);
      if (fire) this.firing(t); else { ju.flash.visible = false; this.muzzle.intensity = 0; }
      if (t >= 8.0 && t < 9.0) { // входит, тяжело ступая
        J.position.x = lerp(58.9, 58.4, ss(8, 9, t));
      }
      if (t >= 15.0 && t < 16.2) { // летит в стену
        const k = lin(15.0, 16.2, t);
        J.position.set(lerp(58.4, 62.2, k), Math.sin(k * Math.PI) * 1.1, lerp(25.75, 26.1, k));
        J.rotation.set(0, -Math.PI / 2, -k * Math.PI / 2);
      }
      if (t >= 16.2 && t < 17.9) { // встаёт и разворачивается к ней
        const k = ss(16.9, 17.8, t);
        J.position.set(lerp(62.2, 62.0, k), 0, 26.1);
        J.rotation.set(0, angLerp(-Math.PI / 2, faceY(62.0, 26.1, 60.2, 25.9), k), lerp(-Math.PI / 2, 0, k));
      }
    }
    // --- камера ---
    const P = [55.6, 1.6, 25.75], F = [55.1, 0.28, 26.2];
    if (t < 1.6) this.cam(...P, 57, 1.4, 25.75);
    else if (t < 3.25) {
      const a = ss(1.6, 2.4, t) * Math.PI; // разворот назад
      const lookY = lerp(1.4, 2.4, ss(1.8, 2.6, t));
      this.cam(...P, P[0] + Math.cos(a) * 2, lookY, P[2] + Math.sin(a) * 2 - 0.3 * ss(1.6, 2.4, t));
    } else if (t < 4.2) { // падение на пол
      const k = ss(3.25, 4.1, t);
      this.cam(lerp(P[0], F[0], k), lerp(1.6, F[1], k * k), lerp(P[2], F[2], k),
        lerp(53.6, 54.6, k), lerp(2.4, 1.9, k), lerp(25.45, 25.3, k), lerp(0, 0.55, k));
    } else if (t < 8.0) { // вид с пола: она нависает
      this.black(0.25 + Math.sin(t * 2.2) * 0.15);
      this.cam(...F, 54.9, 2.1, 25.3, 0.55 - ss(4.2, 7, t) * 0.15);
    } else if (t < 18.0) {
      if (t < 8.3) this.black(0);
      const k = ss(8.0, 8.8, t);
      const lx = lerp(54.9, 58.0, k), ly = lerp(2.1, 1.3, k), lz = lerp(25.3, 25.75, k);
      // во время броска провожаем взглядом Джаггернаута
      const f = ss(15.0, 16.0, t);
      this.cam(...F, lerp(lx, 61.5, f), lerp(ly, 1.0, f), lerp(lz, 26.0, f), lerp(0.4, 0.2, k));
    } else if (t < 20.0) { // встаём
      const k = ss(18.0, 19.8, t);
      this.cam(F[0], lerp(F[1], 1.6, k), F[2], lerp(61.5, 59.5, k), lerp(1.0, 1.5, k), lerp(26.0, 25.6, k), lerp(0.2, 0, k));
    } else { // бежим к выходу мимо драки
      const s = ss(20.0, 24.0, t) * this.runPath.total;
      const p = this.runPath.at(s);
      const bob = Math.sin(t * 15) * 0.05;
      const glance = ss(20.8, 21.4, t) * (1 - ss(22.0, 22.6, t));
      const lx = p.x + p.dx * 3, lz = p.z + p.dz * 3;
      this.cam(p.x, 1.6 + bob, p.z, lerp(lx, 61.0, glance), 1.5, lerp(lz, 26.0, glance));
      if (Math.floor(t * 7.5) !== this.stepK) { this.stepK = Math.floor(t * 7.5); this.audio.step(true); }
      this.black(ss(23.3, 24.1, t));
    }
  }

  // улица: ночь, вертолёт, школа
  goOutside() {
    const s = this.out = new THREE.Scene();
    s.background = new THREE.Color(0x070b18);
    s.fog = new THREE.Fog(0x070b18, 25, 110);
    s.add(new THREE.AmbientLight(0x7080a8, 1.0), new THREE.HemisphereLight(0x8090c8, 0x202018, 0.9));
    const gtex = CM.concreteTex(); gtex.repeat.set(70, 70);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), lambert({ map: gtex, color: 0x707468 }));
    ground.rotation.x = -Math.PI / 2; s.add(ground);
    // школа
    const school = this.school = new THREE.Group(); school.position.set(0, 0, 22); s.add(school);
    const bmat = lambert({ color: 0x5a5248 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(46, 7, 16), bmat); body.position.y = 3.5; school.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(47, 0.6, 17), lambert({ color: 0x302c28 })); roof.position.y = 7.2; school.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(44, 5), basic({ map: windowsTex(), transparent: true, alphaTest: 0.5 }));
    win.position.set(0, 3.6, -8.02); win.rotation.y = Math.PI; school.add(win);
    this.schoolWin = win;
    // звёзды и луна
    const sp = [], r = rng(5);
    for (let i = 0; i < 500; i++) {
      const a = r() * Math.PI * 2, b = 0.08 + r() * 1.3;
      sp.push(Math.cos(a) * Math.cos(b) * 160, Math.sin(b) * 160, Math.sin(a) * Math.cos(b) * 160);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    s.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, fog: false })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: CM.glowTex('230,235,255'), fog: false, depthWrite: false }));
    moon.position.set(-40, 55, -110); moon.scale.set(14, 14, 1); s.add(moon);
    // вертолёт с прожектором
    const H = this.heli = CM.buildHelicopter();
    H.position.set(0, 18, -24); s.add(H);
    const spot = this.heliSpot = new THREE.SpotLight(0xfff2d0, 120, 45, 0.5, 0.6, 1.2);
    spot.position.set(0, 0.6, 1.8); H.add(spot); H.add(spot.target); spot.target.position.set(0, -10, 4);
    // ракета, дым, взрыв
    this.rocket = CM.buildRocket(); this.rocket.visible = false; s.add(this.rocket);
    this.smoke = this.particles(300, { size: 0.5, color: 0x777777, additive: false, drag: 0.5 }, s);
    this.debris = this.particles(300, { size: 0.35, color: 0x221a14, additive: false, gravity: 9, drag: 0.2 }, s);
    this.fire = this.particles(400, { size: 1.6, color: 0xff8030, gravity: -2, drag: 1.2 }, s);
    this.boom = new THREE.Group(); this.boom.visible = false; s.add(this.boom);
    this.boom.position.set(0, 3, 16);
    for (const [c, sc] of [[0xfff0a0, 1], [0xff9030, 1.35], [0xb03010, 1.7]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.userData.k = sc; this.boom.add(m);
    }
    this.boomLight = new THREE.PointLight(0xff8a40, 0, 120, 1); this.boomLight.position.set(0, 6, 10); s.add(this.boomLight);
    this.renderScene = s;
    this.camera.far = 300; this.camera.updateProjectionMatrix();
  }

  goodOutside(t, dt) {
    const H = this.heli, hu = H.userData;
    hu.rotor.rotation.y += dt * 22; hu.tail.rotation.x += dt * 30;
    this.camera.updateMatrixWorld();
    if (t < 29.6) {
      // вертолёт садится, мы бежим к нему
      const k = ss(24.2, 27.8, t);
      H.position.set(0, lerp(18, 0, k), -24);
      H.rotation.set(0, 0, Math.sin(t * 1.3) * 0.04 * (1 - k));
      this.black(1 - lin(24.3, 24.9, t) + ss(29.0, 29.5, t));
      const r = ss(24.6, 29.4, t);
      const z = lerp(2, -18, r), bob = Math.sin(t * 15) * 0.05;
      if (r > 0 && r < 1 && Math.floor(t * 7.5) !== this.stepK) { this.stepK = Math.floor(t * 7.5); this.audio.step(true); }
      this.cam(0.4, 1.6 + bob, z, 0, lerp(6, 1.5, k), -24);
    } else {
      // вид из вертолёта назад: школа уменьшается
      const k = ss(29.6, 36, t);
      H.position.set(lerp(0, 4, k), lerp(0, 22, k), lerp(-24, -52, k));
      H.rotation.set(-0.08 * k, 0, 0);
      this.black(1 - lin(29.6, 30.2, t));
      const sch = this.boom.visible ? (this.v2.set(0, 2, 16)) : this.v2.set(0, 3, 18);
      this.cam(H.position.x + 2.2, H.position.y + 1.3, H.position.z + 0.2, sch.x, sch.y, sch.z);
      if (t >= 32.0 && t < 33.8) { // летит ракета
        const r = lin(32.0, 33.8, t);
        const from = this.v1.set(H.position.x + 1.4, H.position.y + 0.4, H.position.z + 1.6);
        const to = { x: 0, y: 3.5, z: 14.5 };
        this.rocket.visible = true;
        this.rocket.position.set(lerp(from.x, to.x, r), lerp(from.y, to.y, r), lerp(from.z, to.z, r));
        this.rocket.lookAt(to.x, to.y, to.z);
        this.smoke.emit(this.rocket.position.x, this.rocket.position.y, this.rocket.position.z,
          (Math.random() - 0.5), (Math.random() - 0.5) + 0.3, (Math.random() - 0.5), 1.6);
        this.smoke.emit(this.rocket.position.x, this.rocket.position.y, this.rocket.position.z, 0, 0.2, 0, 1.2);
      }
      if (this.boom.visible) {
        const e = t - 33.8;
        for (const m of this.boom.children) {
          const s = (2 + e * 14) * m.userData.k;
          m.scale.set(s, s * 0.8, s);
          m.material.opacity = Math.max(0, 1 - e / 1.6);
        }
        this.boomLight.intensity = Math.max(0, 400 * (1 - e / 2.5));
        if (e < 1.2) for (let i = 0; i < 6; i++) this.fire.emit((Math.random() - 0.5) * 24, 1 + Math.random() * 6, 14 + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 1.5);
      }
      this.flash(ss(35.3, 36.4, t));
    }
  }

  explode() {
    this.rocket.visible = false;
    this.boom.visible = true;
    this.audio.explosion();
    this.shake(0.6);
    this.school.scale.y = 0.45; // от школы мало что осталось
    this.schoolWin.visible = false;
    this.debris.burst(0, 4, 15, 160, 18, 3.5, 6);
    this.fire.burst(0, 4, 15, 120, 8, 1.8, 2);
  }

  // ============================================================
  //  ПЛОХАЯ КОНЦОВКА
  // ============================================================
  setupBad() {
    const A = this.audio, ev = this.verity.evil;
    this.hideNpcs(true);
    ev.position.set(47.5, 0, 25.6); ev.rotation.set(0, Math.PI / 2, 0);
    // бетонная комната за дверью ESCAPE
    const ctex = CM.concreteTex(); ctex.repeat.set(3, 2);
    const cm = lambert({ map: ctex });
    const wall = (w, h, x, y, z, ry, rx = 0) => {
      const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), cm));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); return m;
    };
    wall(6, 8, 60, 0.012, 26, 0, -Math.PI / 2);
    wall(6, 8, 60, 3.16, 26, 0, Math.PI / 2);
    wall(8, 3.2, 62.88, 1.6, 26, -Math.PI / 2);
    wall(6, 3.2, 60, 1.6, 22.12, 0);
    wall(6, 3.2, 60, 1.6, 29.88, Math.PI);
    wall(3, 3.2, 57.12, 1.6, 23.5, Math.PI / 2);
    wall(3.5, 3.2, 57.12, 1.6, 28.25, Math.PI / 2);
    wall(1.5, 0.9, 57.12, 2.75, 25.75, Math.PI / 2);
    this.coldLight = this.add(new THREE.PointLight(0x9ab4d8, 0, 9, 1.3)); this.coldLight.position.set(60.5, 2.8, 27.5);
    // Скромник сидит в углу спиной
    const S = this.shy = this.add(CM.buildShy());
    S.position.set(62.2, 0, 29.2); S.rotation.y = Math.PI / 4;
    CM.poseShy(S, 1);
    this.scaredTex = CM.scaredFaceTex();
    this.doorHome = this.level.escapeDoor.pivot.position.clone();
    // лампы, которые лопнут во время погони
    const spots = this.level.lampSpots;
    this.popIdx = [[55.5, 27], [55.5, 15], [51, 9.5]].map(([x, z]) => spots.findIndex(s => s[0] === x && s[1] === z));
    this.lampSaved = this.popIdx.filter(i => i >= 0).map(i => { const m = new THREE.Matrix4(); this.level.lampMesh.getMatrixAt(i, m); return [i, m]; });
    // звук
    for (let s = 0.05; s < 1.6; s += 0.28) this.at(s, () => A.verityStep({ x: ev.position.x, y: 0.5, z: ev.position.z }));
    this.at(1.6, () => { A.thud(0.6); this.shake(0.2); });
    this.at(2.6, () => A.whoosh());
    this.at(2.9, () => { A.doorBreak(); this.shake(0.35); });
    this.at(3.3, () => { A.thud(1); this.shake(0.3); this.setLights(0.3); this.coldLight.intensity = 3; });
    this.at(5.4, () => A.sobs({ x: 62.2, y: 0.8, z: 29.2 }, 6));
    this.at(11.1, () => { this.screamH = A.shyScream(1); this.shake(0.3); });
    this.at(16.5, () => { if (this.screamH) A.fadeOut(this.screamH, 2); });
    this.at(26.2, () => { this.screamH2 = A.shyScream(1); this.shake(0.5); });
    this.at(26.6, () => { this.black(1); this.bars(false); if (this.screamH2) A.fadeOut(this.screamH2, 4); });
    this.camPath = makePath([[59.3, 26.2], [57.4, 25.75], [55.5, 24.3], [55.5, 9.5], [46, 9.5]]);
    this.vPath = makePath([[57.4, 25.75], [55.5, 24.0], [55.5, 9.5], [20, 9.5]]);
    this.pops = [17.4, 20.9, 24.0];
    this.pops.forEach((pt, k) => this.at(pt, () => this.popLamp(k)));
  }

  popLamp(k) {
    const i = this.popIdx[k];
    if (i < 0) return;
    const [x, z] = this.level.lampSpots[i];
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    this.level.lampMesh.setMatrixAt(i, m);
    this.level.lampMesh.instanceMatrix.needsUpdate = true;
    this.sparks.burst(x, 3.1, z, 50, 3, 1.2, -1);
    this.audio.lampPop({ x, y: 3, z });
  }

  bad(t, dt) {
    const ev = this.verity.evil, u = ev.userData, S = this.shy, su = S.userData;
    let vSpeed = 0;
    // --- Verity ---
    if (t < 1.6) { ev.position.x = lerp(47.5, 54.6, ss(0, 1.6, t) * 0.4 + lin(0, 1.6, t) * 0.6); vSpeed = 6; ev.rotation.x = 0.25; }
    if (t >= 1.5 && t < 3.0) { // хватает
      const k = ss(1.5, 1.9, t);
      u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = -1.45 * k;
      u.arms[0].shoulder.rotation.z = 0.08 - 0.25 * k; u.arms[1].shoulder.rotation.z = -0.08 + 0.25 * k;
      ev.rotation.x = 0.25 * (1 - k);
      if (t > 2.5) { const th = ss(2.5, 2.8, t); u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = lerp(-1.45, -2.2, th); }
    }
    if (t >= 3.0 && t < 13.4) { ev.visible = false; }
    if (t >= 13.4 && t < 16.0) { // в проёме: улыбка гаснет, ей страшно
      if (!this.scared) {
        this.scared = true; ev.visible = true;
        this.faceMesh.material.map = this.scaredTex; this.faceMesh.material.needsUpdate = true;
        for (const [o, p, r] of this.evilSnap) o.rotation.copy(r);
        ev.rotation.order = 'YXZ';
        ev.rotation.set(0.35, Math.PI / 2, 0);
      }
      const k = ss(14.6, 15.6, t);
      ev.position.set(lerp(57.4, 56.9, k), 0, 25.75);
      ev.rotation.x = lerp(0.35, -0.1, k);
      u.arms[0].shoulder.rotation.x = u.arms[1].shoulder.rotation.x = -0.6 * k;
      u.head.rotation.z = Math.sin(t * 30) * 0.05;
    }
    if (t >= 15.6) { // убегает
      const s = (t - 15.6) * 3.6;
      const p = this.vPath.at(s);
      ev.position.set(p.x, 0, p.z);
      ev.rotation.set(0.25, Math.atan2(p.dx, p.dz), 0);
      vSpeed = 7;
    }
    if (vSpeed > 0) animateEvil(ev, dt, vSpeed);
    // --- Скромник ---
    if (t < 11.0) {
      const turn = ss(8.0, 10.8, t);
      su.neck.rotation.y = -2.2 * turn;
      su.spine.rotation.y = -0.6 * turn;
      su.spine.rotation.x = 0.55 + Math.sin(t * 5) * 0.03 * (t > 5.4 ? 1 : 0); // всхлипы
    } else if (t < 15.5) { // закрывает лицо, встаёт, кричит
      const k = ss(11.0, 12.4, t);
      CM.poseShy(S, 1 - k);
      S.rotation.y = angLerp(Math.PI / 4, faceY(62.2, 29.2, 59.4, 26.2), k);
      su.neck.rotation.y = lerp(-2.2, 0, k);
      su.spine.rotation.y = lerp(-0.6, 0, k);
      su.spine.rotation.x = lerp(0.55, 0.35, k) + (Math.random() - 0.5) * 0.08;
      su.neck.rotation.x = 0.6 * k;
      for (const [i, s] of [[0, 1], [1, -1]]) {
        su.arms[i].sh.rotation.x = -2.3 * k + (Math.random() - 0.5) * 0.1; // ладони на лице
        su.arms[i].sh.rotation.z = 0.35 * s * k;
        su.arms[i].el.rotation.x = 2.9 * k;
      }
      su.head.rotation.z = (Math.random() - 0.5) * 0.25 * k;
      S.position.set(62.2 - k * 0.8, 0, 29.2 - k * 0.8);
    } else { // рывок и погоня
      const run = t * 16;
      let x, z, dirY;
      if (t < 16.6) {
        const k = ss(15.5, 16.6, t);
        x = lerp(61.4, 59.4, k); z = lerp(28.4, 26.4, k);
        dirY = faceY(61.4, 28.4, 59.4, 26.4);
      } else {
        const sc = this.camS;
        let gap = 4.5;
        if (t > 25.2) gap = lerp(4.5, 1.7, ss(25.2, 26.2, t));
        if (t > 26.2) gap = lerp(1.7, 0.55, ss(26.2, 26.55, t));
        const p = this.camPath.at(Math.max(0, sc - gap));
        x = p.x; z = p.z; dirY = Math.atan2(p.dx, p.dz);
        if (t > 25.2) { x = lerp(x, 46 + gap, 1); z = 9.5; dirY = -Math.PI / 2; }
      }
      S.position.set(x, 0, z); S.rotation.y = dirY;
      CM.poseShy(S, 0, run, 1);
      for (const [i, s] of [[0, 1], [1, -1]]) {
        su.arms[i].sh.rotation.x = t > 26.2 ? -1.6 : Math.sin(run + i * Math.PI) * 0.9;
        su.arms[i].sh.rotation.z = -0.15 * s;
        su.arms[i].el.rotation.x = t > 26.2 ? 0 : -0.6;
      }
      su.neck.rotation.set(-0.3, 0, (Math.random() - 0.5) * 0.3);
      su.head.rotation.z = (Math.random() - 0.5) * 0.3;
    }
    // --- мигание света в погоне ---
    if (t > 16.4 && t < 26.6) this.setLights(Math.random() < 0.18 ? 0.15 : 1);
    // --- камера ---
    const VP = [55.6, 1.6, 25.75];
    if (t < 0.9) this.cam(...VP, 57, 1.4, 25.75);
    else if (t < 1.5) {
      const a = ss(0.9, 1.25, t) * Math.PI;
      this.cam(...VP, VP[0] + Math.cos(a) * 2, lerp(1.4, 2.0, ss(0.9, 1.4, t)), VP[2] + Math.sin(a) * 2);
    } else if (t < 2.6) { // подняли в воздух
      const k = ss(1.5, 1.95, t);
      ev.updateMatrixWorld(true); u.head.getWorldPosition(this.v1);
      this.cam(lerp(VP[0], 55.3, k), lerp(1.6, 2.35, k), VP[2], this.v1.x, this.v1.y, this.v1.z, Math.sin(t * 9) * 0.06);
      this.shake(0.04);
    } else if (t < 3.3) { // бросок сквозь дверь
      const k = ss(2.6, 3.3, t);
      const d = this.level.escapeDoor.pivot;
      if (t > 2.85) {
        const dk = lin(2.85, 3.5, t);
        d.position.set(lerp(this.doorHome.x, 61.0, dk), Math.sin(dk * Math.PI) * 0.7, this.doorHome.z);
        d.rotation.set(0, Math.PI / 2 + dk * 0.7, -dk * 1.45);
      }
      this.cam(lerp(55.3, 59.4, k), lerp(2.35, 0.35, k * k), lerp(25.75, 25.9, k),
        lerp(58, 62, k), lerp(2.2, 0.8, k), lerp(25.75, 26.6, k), lerp(0, 0.6, k));
    } else if (t < 13.4) { // бетонная комната; садимся и смотрим в угол
      const d = this.level.escapeDoor.pivot;
      if (t < 3.6) { const dk = lin(2.85, 3.5, t); d.position.set(lerp(this.doorHome.x, 61.0, dk), Math.sin(dk * Math.PI) * 0.7, this.doorHome.z); d.rotation.set(0, Math.PI / 2 + dk * 0.7, -dk * 1.45); }
      const k = ss(4.0, 5.6, t), z = ss(8.0, 11.0, t);
      S.updateMatrixWorld(true); su.head.getWorldPosition(this.v1);
      const lx = lerp(61.5, this.v1.x, k), ly = lerp(3.0, this.v1.y - 0.1, k), lz = lerp(27.5, this.v1.z, k);
      this.cam(lerp(59.4, 59.5, k), lerp(0.35, 0.95, k), lerp(25.9, 26.2, k), lx, ly, lz, lerp(0.6, 0, k));
      this.fov(lerp(72, 48, z));
      if (t > 11) this.fov(lerp(48, 64, ss(11, 11.4, t)));
    } else if (t < 16.0) { // она в проёме — испугалась
      this.fov(60);
      ev.updateMatrixWorld(true); u.head.getWorldPosition(this.v1);
      const k = ss(15.0, 15.8, t);
      this.cam(59.6, 1.3, 26.9, lerp(this.v1.x, 60.5, k), lerp(this.v1.y, 1.3, k), lerp(this.v1.z, 28.0, k));
    } else if (t < 25.2) { // погоня
      this.fov(78);
      this.camS = (t - 16.0) / 9.2 * this.camPath.total;
      const p = this.camPath.at(this.camS);
      const bob = Math.sin(t * 16) * 0.06;
      if (Math.floor(t * 8) !== this.stepK) { this.stepK = Math.floor(t * 8); this.audio.step(true); }
      this.cam(p.x, 1.6 + bob, p.z, p.x + p.dx * 3, 1.5, p.z + p.dz * 3, Math.sin(t * 8) * 0.03);
    } else { // оборачиваемся — он уже рядом
      this.camS = this.camPath.total;
      const a = ss(25.2, 25.9, t) * Math.PI; // смотрели в -x, поворачиваемся к +x
      S.updateMatrixWorld(true); su.head.getWorldPosition(this.v1);
      const look = ss(25.6, 26.0, t);
      const lx = lerp(46 - Math.cos(a) * 3, this.v1.x, look), ly = lerp(1.5, this.v1.y, look), lz = lerp(9.5 - Math.sin(a) * 0.6, this.v1.z, look);
      this.cam(46, 1.6, 9.5, lx, ly, lz);
      if (t > 26.2) this.shake(0.12);
    }
  }

  // ============================================================
  //  СЕКРЕТНАЯ КОНЦОВКА
  // ============================================================
  setupSecret() {
    const A = this.audio, ev = this.verity.evil, cam = this.camera;
    A.stopAll(); // всё замирает, звуки обрываются
    this.q0 = cam.quaternion.clone();
    this.p0 = cam.position.clone();
    // тетрадь перед глазами
    const nb = this.nb = CM.makeOpenNotebook();
    cam.add(nb.root);
    nb.root.position.set(0, -0.45, -0.34); nb.root.rotation.x = -0.35;
    this.letterXs = nb.draw(0, 0);
    const pen = buildItemModel('pen'); pen.scale.setScalar(0.9);
    const penG = this.penG = new THREE.Group();
    pen.position.set(0.105 * 0.9, -0.02 * 0.9, 0);
    penG.add(pen); penG.rotation.set(0, -0.6, 0.6); penG.visible = false;
    nb.root.add(penG);
    for (let i = 0; i < 6; i++) this.at(1.6 + i, () => A.scratch(0.7));
    this.at(9.2, () => this.placeVerity());
    this.at(11.4, () => { A.rumble(); this.shake(0.12); });
    this.at(12.6, () => { A.rumble(); this.shake(0.15); });
    this.at(13.6, () => { A.playMusic('secretMusic'); this.shake(0.2); });
    this.at(22.0, () => { A.dissolve(); this.startDissolve(); });
    this.at(30.3, () => this.toDoor());
    this.at(31.2, () => { this.level.setDoor(this.level.escapeDoor, true, 0.35); A.doorCreak({ x: 57, y: 1.2, z: 25.75 }, false); });
  }

  // ставим Verity перед игроком так, чтобы между ними не было стен
  placeVerity() {
    const nb = this.nb;
    if (nb) { this.camera.remove(nb.root); this.nb = null; }
    const ev = this.verity.evil, px = this.p0.x, pz = this.p0.z;
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q0); fw.y = 0; fw.normalize();
    let best = null, bestScore = -Infinity;
    for (const pass of [0, 1]) {
      for (const n of this.nav.nodes) {
        if (pass === 0 && n.room >= 0) continue;
        const d = Math.hypot(n.x - px, n.z - pz);
        if (d < 3.0 || d > 7.0) continue;
        if (!lineClear(px, pz, n.x, n.z, this.level.colliders, 0.35)) continue;
        const cos = ((n.x - px) * fw.x + (n.z - pz) * fw.z) / d;
        const score = cos * 2 - Math.abs(d - 4.3) * 0.4;
        if (score > bestScore) { bestScore = score; best = n; }
      }
      if (best) break;
    }
    const vx = best ? best.x : px + fw.x * 3, vz = best ? best.z : pz + fw.z * 3;
    ev.position.set(vx, 0, vz);
    ev.rotation.set(0, faceY(vx, vz, px, pz), 0);
    // божество спустится у неё за спиной и чуть сбоку, чтобы его было видно (если там нет стены)
    const dx = (vx - px), dz = (vz - pz), L = Math.hypot(dx, dz) || 1;
    const fx = dx / L, fz = dz / L, sx = -fz, sz = fx;
    const clear = (x, z) => lineClear(vx, vz, x, z, this.level.wallBoxes, 0.45);
    let spot = null;
    for (const [b, s] of [[1.2, 1.0], [1.2, -1.0], [1.4, 0.7], [1.4, -0.7], [1.5, 0.4], [1.5, -0.4], [1.5, 0], [0.8, 0], [0.3, 0]]) {
      const x = vx + fx * b + sx * s, z = vz + fz * b + sz * s;
      if (clear(x, z)) { spot = { x, z }; break; }
    }
    this.godPos = spot || { x: vx, z: vz };
    this.vPos = { x: vx, z: vz };
    const cx = (vx + this.godPos.x) / 2, cz = (vz + this.godPos.z) / 2;
    this.crack = CM.makeCrack();
    const cr = this.add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: this.crack.tex, transparent: true, depthWrite: false, fog: false })));
    cr.position.set(cx, 3.17, cz); cr.rotation.x = Math.PI / 2;
    this.holyLight = this.add(new THREE.PointLight(0xfff6e0, 0, 16, 1)); this.holyLight.position.set(cx, 2.6, cz);
    const god = this.god = this.add(CM.buildDeity());
    god.position.set(this.godPos.x, 3.6, this.godPos.z); god.scale.setScalar(1.3);
    god.rotation.y = faceY(this.godPos.x, this.godPos.z, px, pz);
    god.visible = false;
    god.traverse(m => { if (m.isMesh && m.material.emissive) m.material.emissive.setHex(0x26231c); });
    const colG = new THREE.CylinderGeometry(0.55, 0.75, 3.2, 14, 1, true); colG.translate(0, 1.6, 0);
    this.column = this.add(new THREE.Mesh(colG, new THREE.MeshBasicMaterial({ color: 0xfff8d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    this.column.position.set(vx, 0, vz);
    this.dust = this.particles(900, { size: 0.05, color: 0xffe890, gravity: -1.2, drag: 0.6 });
  }

  startDissolve() {
    const ev = this.verity.evil, u = ev.userData;
    ev.updateMatrixWorld(true);
    // порядок: ноги, руки, тело, голова, лицо (улыбка — последней)
    const groups = [[u.legs[0].hip, u.legs[1].hip], [u.arms[0].shoulder, u.arms[1].shoulder],
      ev.children.filter(c => c.isMesh), [u.head.children[0], u.neck.children[0]], [this.faceMesh]];
    this.dissolveGroups = groups.map((objs, i) => {
      const pts = [];
      for (const o of objs) o.traverse(m => {
        if (!m.isMesh) return;
        const a = m.geometry.attributes.position, v = new THREE.Vector3();
        const step = Math.max(1, Math.floor(a.count / 40));
        for (let k = 0; k < a.count; k += step) { v.fromBufferAttribute(a, k).applyMatrix4(m.matrixWorld); pts.push(v.clone()); }
      });
      return { objs, pts, t: 22.4 + i * 1.0 + (i === 4 ? 0.6 : 0), done: false };
    });
  }

  toDoor() {
    // свет погас, мы снова у выхода — дверь открывается сама
    for (const o of [this.god, this.column]) if (o) o.visible = false;
    if (this.crack) this.crack.draw(1, 0);
    this.holyLight && (this.holyLight.intensity = 0);
    this.verity.evil.visible = false;
    const dawn = this.add(new THREE.Mesh(new THREE.PlaneGeometry(8, 3.2), basic({ map: CM.dawnTex(), fog: false })));
    dawn.position.set(62.88, 1.6, 26); dawn.rotation.y = -Math.PI / 2;
    this.dawnLight = this.add(new THREE.PointLight(0xffd8a0, 0, 16, 1)); this.dawnLight.position.set(60, 1.8, 26);
    this.setLights(1);
  }

  secret(t, dt) {
    const ev = this.verity.evil, u = ev.userData, cam = this.camera;
    // --- тетрадь ---
    if (this.nb && t < 9.2) {
      const nb = this.nb;
      nb.root.position.y = lerp(-0.45, -0.035, ss(0.5, 1.4, t)) - ss(8.4, 9.1, t) * 0.4;
      nb.root.position.z = -0.34 - ss(7.6, 8.2, t) * 0.3; // отодвигаем, чтобы обложка не закрыла весь экран
      const w = t - 1.6, i = Math.floor(w), p = clamp01((w - i) / 0.8);
      if (w >= 0 && i < 6) {
        nb.draw(i, p);
        const [x0, x1] = this.letterXs[i];
        const cx = x0 + (x1 - x0) * p, cy = 70 + Math.abs(Math.sin(p * Math.PI * 3)) * 22;
        this.penG.visible = true;
        this.penG.position.set(-0.2 + cx / 256 * 0.4, 0.125 - cy / 160 * 0.25, 0.012);
      } else if (w >= 6) {
        nb.draw(6, 0);
        this.penG.visible = false;
        nb.rightPivot.rotation.y = -Math.PI * ss(7.8, 8.6, t);
      }
      cam.position.copy(this.p0); cam.quaternion.copy(this.q0);
      return;
    }
    if (!this.vPos) return;
    const V = this.vPos, G = this.godPos, god = this.god;
    // --- Verity смотрит вверх, дрожит ---
    if (t < 22.0) {
      const up = ss(10.5, 12.0, t);
      u.neck.rotation.x = lerp(0.18, -0.5, up);
      u.head.rotation.x = lerp(-0.18, -0.55, up);
      const tr = ss(19.0, 20.0, t) * 0.03;
      ev.position.set(V.x + (Math.random() - 0.5) * tr, 0, V.z + (Math.random() - 0.5) * tr);
      if (t > 19) for (const a of u.arms) a.shoulder.rotation.x = -0.25 + (Math.random() - 0.5) * 0.15;
    }
    // --- трещина и свет ---
    if (this.crack && t < 30.3) {
      const k = ss(11.4, 13.6, t), glow = ss(13.4, 14.4, t) * (1 - ss(27.0, 30.0, t));
      this.crack.draw(k, glow);
      this.holyLight.intensity = glow * 14;
      this.setLights(1 - glow * 0.4);
    }
    // --- божество спускается и поднимается обратно ---
    if (god && t < 30.3) {
      god.visible = t > 14.0;
      const y = lerp(3.6, 0.3, ss(14.0, 19.0, t)) + ss(27.0, 30.0, t) * 3.4;
      god.position.y = y + Math.sin(t * 1.5) * 0.04;
      god.userData.glow.material.opacity = 0.16 + Math.sin(t * 3) * 0.05;
      this.column.material.opacity = ss(19.0, 20.5, t) * 0.28 * (1 - ss(26.5, 28.5, t));
    }
    // --- рассыпается в светящиеся пиксели ---
    if (this.dissolveGroups) {
      for (const g of this.dissolveGroups) {
        if (!g.done && t >= g.t) {
          g.done = true;
          for (const o of g.objs) o.visible = false;
          for (const p of g.pts) this.dust.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.6, Math.random() * 0.8, (Math.random() - 0.5) * 0.6, 2 + Math.random() * 2);
        }
        if (!g.done && t > g.t - 0.8) // перед исчезновением части уже искрит
          for (let k = 0; k < 2; k++) { const p = g.pts[(Math.random() * g.pts.length) | 0]; if (p) this.dust.emit(p.x, p.y, p.z, 0, 0.6, 0, 1); }
      }
    }
    // --- камера ---
    if (t < 30.3) {
      ev.updateMatrixWorld(true); u.head.getWorldPosition(this.v1);
      let look;
      if (t < 14) look = this.v2.set(V.x, lerp(this.v1.y, 2.7, ss(11.0, 13.0, t)), V.z);
      else if (t < 22) look = this.v2.set(lerp(V.x, G.x, 0.5), lerp(2.7, 2.0, ss(14, 19, t)), lerp(V.z, G.z, 0.5));
      else if (t < 27) look = this.v2.set(V.x, lerp(2.0, 2.4, ss(22, 26.5, t)), V.z);
      else look = this.v2.set(G.x, lerp(2.4, 3.1, ss(27, 30, t)), G.z);
      if (t < 10.5) { // плавно поворачиваемся к ней
        cam.position.copy(this.p0);
        const q = new THREE.Quaternion();
        const m = new THREE.Matrix4().lookAt(this.p0, look, new THREE.Vector3(0, 1, 0));
        q.setFromRotationMatrix(m);
        cam.quaternion.copy(this.q0).slerp(q, ss(9.2, 10.4, t));
        if (this.shakeAmt) cam.position.x += (Math.random() - 0.5) * this.shakeAmt;
      } else this.cam(this.p0.x, this.p0.y, this.p0.z, look.x, look.y, look.z);
      this.black(ss(29.6, 30.3, t));
      this.fov(lerp(72, 58, ss(14, 19, t)));
    } else {
      // у двери ESCAPE: рассвет
      this.fov(72);
      this.black(1 - lin(30.6, 31.2, t));
      const k = ss(31.2, 34.0, t);
      this.cam(lerp(54.6, 55.9, k), 1.6, 25.75, 60, 1.5, 25.75);
      if (this.dawnLight) this.dawnLight.intensity = ss(31.4, 33.0, t) * 20;
      this.flash(ss(33.0, 34.3, t));
    }
  }
}

// ---------- текстуры для улицы ----------
function nightDoorTex() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 48;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 48);
  gr.addColorStop(0, '#0d1838'); gr.addColorStop(0.62, '#2c4278'); gr.addColorStop(0.63, '#2a2e26'); gr.addColorStop(1, '#151612');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 48);
  const r = rng(12);
  g.fillStyle = '#fff';
  for (let i = 0; i < 12; i++) g.fillRect((r() * 30) | 0, (r() * 26) | 0, 2, 2);
  g.fillStyle = '#e8ecff'; g.beginPath(); g.arc(22, 8, 3, 0, Math.PI * 2); g.fill();
  return toTexture(c, { repeat: false });
}

function windowsTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 16;
  const g = c.getContext('2d'), r = rng(33);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 16; i++) {
    g.fillStyle = r() < 0.35 ? '#ffe9a0' : '#1a1e2a';
    g.fillRect(2 + i * 8, 2 + row * 8, 5, 5);
  }
  return toTexture(c, { repeat: false });
}
