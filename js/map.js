// Карта школы: постоянная, одноэтажная. Ничего не генерируется случайно.
//
//  Вид сверху (x вправо, z вниз):
//
//         V0      ряд 1 (6 кабинетов)     V1                       V2
//        ┌──┬───────┬───────┬───────┬──┬───────┬───────┬───────┬──┐
//        │  │  101  │  102  │  103  │  │  104  │  105  │  106  │  │
//  ┌─────┤  ├───╥───┴───╥───┴───╥───┤  ├───╥───┴───╥───┴───╥───┤  │
//  │     │          коридор H1                                    │
//  │СТАРТ├  ├───╨───┬───╨───┬───────┤  ├───╨───┬───────┬───╨───┤  │
//  │ХОЛЛ │  │  201  │  202  │  203  │  │  204  │  205  │  206  │  │
//  │     │  ├───────┴───╥───┴───────┤  ├───────┴───╥───┴───────┤  │
//  │     │          коридор H2                                    │
//  └─────┤  ├───╥───┬───╥───┬───╥───┤  ├───╥───┬───╥───┬───╥───┤  ├──────┐
//        │  │  301  │  302  │  303  │  │  304  │  305  │  306  │  ║ESCAPE│
//        └──┴───────┴───────┴───────┴──┴───────┴───────┴───────┴──┴──────┘
//
import * as THREE from 'three';
import { CFG } from './config.js';
import { QuadBuilder, part, merge } from './geo.js';
import { lambert, basic } from './psx.js';
import * as TX from './textures.js';

export const X0 = -12, Z0 = 0, X1 = 63, Z1 = 30, CELL = 0.5;
export const GW = Math.round((X1 - X0) / CELL), GH = Math.round((Z1 - Z0) / CELL);
export const R_VOID = 0, R_CORR = 1, R_ESC = 2, R_ROOM = 10;

const ROOM_XS = [3, 11, 19, 30, 38, 46];
const ROOM_ZS = [0, 11, 22];
const ROOM_SIZE = 8;
export const CORRIDORS = [
  { x0: 0, x1: 57, z0: 8, z1: 11 },   // H1
  { x0: 0, x1: 57, z0: 19, z1: 22 },  // H2
  { x0: 0, x1: 3, z0: 0, z1: 30 },    // V0
  { x0: 27, x1: 30, z0: 0, z1: 30 },  // V1
  { x0: 54, x1: 57, z0: 0, z1: 30 },  // V2
  { x0: -12, x1: 0, z0: 8, z1: 22 },  // стартовый холл
];
export const ESCAPE_ROOM = { x0: 57, x1: 63, z0: 22, z1: 30 };
export const START_POS = { x: -8.5, z: 15, yaw: -Math.PI / 2 }; // смотрим на +x (вглубь школы)
export const VERITY_HOME = { x: -3.5, z: 15 };

// Раскладка мебели в кабинете (локальные координаты от угла кабинета)
export const DESKS_LOCAL = [];
for (const lx of [3.6, 5.6]) for (const lz of [2, 4, 6]) DESKS_LOCAL.push({ lx, lz });
export const DOOR_LX = 6.75; // центр двери по x внутри кабинета

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.grid = new Int16Array(GW * GH);
    this.open = new Set();
    this.rooms = [];
    this.doors = [];
    this.wallBoxes = [];     // стены (для столкновений и видимости)
    this.furnBoxes = [];     // парты и столы
    this.colliders = [];     // всё, во что упирается игрок
    this.lampSpots = [];
    this.makeLayout();
    this.buildWalls();
    this.buildFloors();
    this.buildDoors();
    this.buildRooms();
    this.buildLamps();
    this.buildSigns();
    this.buildLockers();
    this.colliders = [...this.wallBoxes, ...this.furnBoxes, ...this.doors.map(d => d.box)];
  }

  // ---------- сетка помещений ----------
  fill(x0, z0, x1, z1, id) {
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const cx = X0 + (i + 0.5) * CELL, cz = Z0 + (j + 0.5) * CELL;
      if (cx > x0 && cx < x1 && cz > z0 && cz < z1) this.grid[j * GW + i] = id;
    }
  }
  cell(i, j) { return (i < 0 || j < 0 || i >= GW || j >= GH) ? R_VOID : this.grid[j * GW + i]; }
  regionAt(x, z) { return this.cell(Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)); }
  roomAt(x, z) { const r = this.regionAt(x, z); return r >= R_ROOM ? this.rooms[r - R_ROOM] : null; }

  makeLayout() {
    for (const c of CORRIDORS) this.fill(c.x0, c.z0, c.x1, c.z1, R_CORR);
    this.fill(ESCAPE_ROOM.x0, ESCAPE_ROOM.z0, ESCAPE_ROOM.x1, ESCAPE_ROOM.z1, R_ESC);
    let idx = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
      const rx = ROOM_XS[c], rz = ROOM_ZS[r];
      // с какой стороны дверь: 'N' — стена z=rz, 'S' — стена z=rz+8
      let side;
      if (r === 0) side = 'S';
      else if (r === 2) side = 'N';
      else side = c % 2 === 0 ? 'N' : 'S';
      const room = {
        index: idx, num: (r + 1) * 100 + c + 1, rx, rz, side,
        cx: rx + ROOM_SIZE / 2, cz: rz + ROOM_SIZE / 2,
        doorWallZ: side === 'N' ? rz : rz + ROOM_SIZE,
        inward: side === 'N' ? 1 : -1, // куда «внутрь» кабинета по z от двери
      };
      this.rooms.push(room);
      this.fill(rx, rz, rx + ROOM_SIZE, rz + ROOM_SIZE, R_ROOM + idx);
      this.addOpening('h', rx + DOOR_LX - 0.75, rx + DOOR_LX + 0.75, room.doorWallZ);
      idx++;
    }
    // дверь выхода: западная стена комнаты ESCAPE
    this.escapeGap = { z0: 25, z1: 26.5, x: ESCAPE_ROOM.x0 };
    this.addOpening('v', this.escapeGap.z0, this.escapeGap.z1, this.escapeGap.x);
  }

  addOpening(kind, a0, a1, line) {
    if (kind === 'h') {
      const j = Math.round((line - Z0) / CELL);
      for (let i = Math.round((a0 - X0) / CELL); i < Math.round((a1 - X0) / CELL); i++) this.open.add(`h${i},${j}`);
    } else {
      const i = Math.round((line - X0) / CELL);
      for (let j = Math.round((a0 - Z0) / CELL); j < Math.round((a1 - Z0) / CELL); j++) this.open.add(`v${i},${j}`);
    }
  }

  // ---------- стены ----------
  buildWalls() {
    const H = CFG.WALL_H, T = 0.1;
    const qbCorr = new QuadBuilder();  // стороны стен, смотрящие в коридор
    const qbRoom = new QuadBuilder();  // стороны стен, смотрящие в кабинет
    this.qbCorr = qbCorr; this.qbRoom = qbRoom;
    const roomy = (id) => id >= R_ROOM || id === R_ESC;
    const kindOf = (id) => id === R_VOID ? 0 : (roomy(id) ? 2 : 1);
    const pick = (k) => (k === 2 ? qbRoom : qbCorr);
    // horiz: стена вдоль x на линии z; a — регион со стороны -z, b — со стороны +z
    const emit = (horiz, line, s0, s1, ka, kb) => {
      let b;
      if (horiz) b = { x0: s0 - T, x1: s1 + T, z0: line - T, z1: line + T };
      else b = { x0: line - T, x1: line + T, z0: s0 - T, z1: s1 + T };
      this.wallBoxes.push(b);
      const f = horiz
        ? { nz: ka, pz: kb, nx: 1, px: 1 }
        : { nx: ka, px: kb, nz: 1, pz: 1 };
      for (const face of ['px', 'nx', 'pz', 'nz']) {
        if (f[face] === 0) continue; // сторона в пустоту не видна
        pick(f[face]).wallBox(b.x0, b.x1, 0, H, b.z0, b.z1, H, face);
      }
    };
    const scan = (horiz) => {
      const outer = horiz ? GH : GW, inner = horiz ? GW : GH;
      for (let L = 0; L <= outer; L++) {
        let start = -1, key = '', ka = 0, kb = 0;
        for (let t = 0; t <= inner; t++) {
          let wall = false, nk = '', na = 0, nb = 0;
          if (t < inner) {
            const a = horiz ? this.cell(t, L - 1) : this.cell(L - 1, t);
            const b = horiz ? this.cell(t, L) : this.cell(L, t);
            wall = a !== b && !this.open.has(horiz ? `h${t},${L}` : `v${L},${t}`);
            na = kindOf(a); nb = kindOf(b); nk = na + ':' + nb;
          }
          if (start >= 0 && (!wall || nk !== key)) {
            const line = (horiz ? Z0 : X0) + L * CELL, o = horiz ? X0 : Z0;
            emit(horiz, line, o + start * CELL, o + t * CELL, ka, kb);
            start = -1;
          }
          if (wall && start < 0) { start = t; key = nk; ka = na; kb = nb; }
        }
      }
    };
    scan(true);
    scan(false);
    // перемычки над дверями
    for (const r of this.rooms) {
      const gx0 = r.rx + DOOR_LX - 0.75, gx1 = r.rx + DOOR_LX + 0.75, z = r.doorWallZ;
      qbRoom.wallBox(gx0, gx1, CFG.DOOR_H, H, z - T, z + T, H);
    }
    qbRoom.wallBox(this.escapeGap.x - T, this.escapeGap.x + T, CFG.DOOR_H, H, this.escapeGap.z0, this.escapeGap.z1, H);

    this.matWallCorr = lambert({ map: TX.wallTex('#3e5a52', '#a39e82', '#2a3c37') });
    this.matWallRoom = lambert({ map: TX.wallTex('#4a5560', '#a7a291', '#323a42') });
    this.scene.add(new THREE.Mesh(qbCorr.build(), this.matWallCorr));
    this.scene.add(new THREE.Mesh(qbRoom.build(), this.matWallRoom));
  }

  // ---------- пол и потолок ----------
  buildFloors() {
    const qbC = new QuadBuilder(), qbR = new QuadBuilder(), qbCeil = new QuadBuilder();
    for (const c of CORRIDORS) qbC.flat(c.x0, c.x1, c.z0, c.z1, 0, true, 2);
    qbC.flat(ESCAPE_ROOM.x0, ESCAPE_ROOM.x1, ESCAPE_ROOM.z0, ESCAPE_ROOM.z1, 0, true, 2);
    for (const r of this.rooms) qbR.flat(r.rx, r.rx + ROOM_SIZE, r.rz, r.rz + ROOM_SIZE, 0, true, 2);
    // полоски пола в дверных проёмах
    for (const r of this.rooms) qbR.flat(r.rx + DOOR_LX - 0.75, r.rx + DOOR_LX + 0.75, r.doorWallZ - 0.1, r.doorWallZ + 0.1, 0.001, true, 2);
    qbC.flat(this.escapeGap.x - 0.1, this.escapeGap.x + 0.1, this.escapeGap.z0, this.escapeGap.z1, 0.001, true, 2);
    qbCeil.flat(X0, X1, Z0, Z1, CFG.WALL_H, false, 2);
    this.scene.add(new THREE.Mesh(qbC.build(), lambert({ map: TX.corridorFloorTex() })));
    this.scene.add(new THREE.Mesh(qbR.build(), lambert({ map: TX.roomFloorTex() })));
    this.scene.add(new THREE.Mesh(qbCeil.build(), lambert({ map: TX.ceilingTex() })));
  }

  // ---------- двери ----------
  buildDoors() {
    const doorGeo = new THREE.BoxGeometry(1.3, CFG.DOOR_H - 0.02, 0.06);
    doorGeo.translate(0.65, (CFG.DOOR_H - 0.02) / 2, 0);
    const knobGeo = new THREE.BoxGeometry(0.1, 0.05, 0.14);
    const doorMat = lambert({ map: TX.doorTex() });
    const escMat = lambert({ map: TX.escapeDoorTex() });
    const knobMat = lambert({ color: 0xb8b090 });
    const mk = (opts) => {
      const pivot = new THREE.Group();
      const panel = new THREE.Mesh(doorGeo, opts.escape ? escMat : doorMat);
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.position.set(1.15, 1.0, 0);
      pivot.add(panel, knob);
      pivot.position.set(opts.hx, 0, opts.hz);
      pivot.rotation.y = opts.baseRot;
      this.scene.add(pivot);
      const d = {
        id: this.doors.length, pivot, ...opts,
        isOpen: false, angle: 0, target: 0, speed: Math.PI / 2 / 0.55,
      };
      this.doors.push(d);
      return d;
    };
    for (const r of this.rooms) {
      const gx0 = r.rx + DOOR_LX - 0.75, gx1 = r.rx + DOOR_LX + 0.75, z = r.doorWallZ;
      // петля у левого края проёма, створка вдоль +x; открывается внутрь кабинета
      r.door = mk({
        room: r, x: r.rx + DOOR_LX, z, hx: gx0 + 0.1, hz: z, baseRot: 0,
        openRot: r.inward > 0 ? -Math.PI / 2 : Math.PI / 2,
        box: { x0: gx0, x1: gx1, z0: z - 0.1, z1: z + 0.1 },
        axis: 'x',
      });
    }
    // дверь ESCAPE (вдоль z, в стене x=57), открывается наружу в комнату выхода
    const g = this.escapeGap;
    this.escapeDoor = mk({
      escape: true, x: g.x, z: (g.z0 + g.z1) / 2, hx: g.x, hz: g.z1 - 0.1,
      baseRot: Math.PI / 2, // створка вдоль -z от петли
      openRot: -Math.PI / 2,
      box: { x0: g.x - 0.1, x1: g.x + 0.1, z0: g.z0, z1: g.z1 },
      axis: 'z', locked: true,
    });
  }

  setDoor(d, open, speedMul = 1) {
    d.isOpen = open;
    d.target = open ? 1 : 0;
    d.speed = (Math.PI / 2 / 0.55) * speedMul;
    d.box.off = open;
  }

  updateDoors(dt) {
    for (const d of this.doors) {
      if (d.angle !== d.target) {
        const step = dt * d.speed / (Math.PI / 2);
        d.angle = d.target > d.angle ? Math.min(d.target, d.angle + step) : Math.max(d.target, d.angle - step);
        d.pivot.rotation.y = d.baseRot + d.openRot * d.angle;
      }
    }
    for (const l of this.lockers) {
      if (l.target > 0 && l.angle >= l.target - 0.01) { l.hold -= dt; if (l.hold <= 0) l.target = 0; }
      const k = Math.min(1, dt * 9);
      l.angle += (l.target - l.angle) * k;
      l.pivot.rotation.y = -l.angle;
    }
  }

  resetDoors() {
    for (const d of this.doors) {
      d.isOpen = false; d.target = 0; d.angle = 0; d.box.off = false;
      d.pivot.rotation.y = d.baseRot;
    }
    for (const l of this.lockers) { l.angle = 0; l.target = 0; l.pivot.rotation.y = 0; l.pivot.visible = true; }
  }

  // ---------- кабинеты ----------
  buildRooms() {
    // общие геометрии мебели
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 6);
    const wood = 0x8a6440, metal = 0x55585c, top = 0xa47a4e;
    // парта: ширина вдоль z 1.0, глубина по x 0.6
    this.deskGeo = merge([
      part(box, top, 0, 0.73, 0, 0, 0, 0, 0.6, 0.04, 1.0),
      part(box, wood, 0, 0.5, 0, 0, 0, 0, 0.5, 0.25, 0.04),
      part(box, metal, 0, 0.36, -0.46, 0, 0, 0, 0.5, 0.72, 0.04),
      part(box, metal, 0, 0.36, 0.46, 0, 0, 0, 0.5, 0.72, 0.04),
    ]);
    this.chairGeo = merge([
      part(box, 0x3d5a7a, 0, 0.45, 0, 0, 0, 0, 0.4, 0.04, 0.4),
      part(box, 0x3d5a7a, 0.19, 0.72, 0, 0, 0, 0, 0.04, 0.42, 0.4),
      part(cyl, metal, -0.16, 0.22, -0.16, 0, 0, 0, 0.02, 0.45, 0.02),
      part(cyl, metal, -0.16, 0.22, 0.16, 0, 0, 0, 0.02, 0.45, 0.02),
      part(cyl, metal, 0.16, 0.22, -0.16, 0, 0, 0, 0.02, 0.45, 0.02),
      part(cyl, metal, 0.16, 0.22, 0.16, 0, 0, 0, 0.02, 0.45, 0.02),
    ]);
    const tdeskGeo = merge([
      part(box, 0x6e4a2c, 0, 0.78, 0, 0, 0, 0, 0.85, 0.05, 1.6),
      part(box, 0x5c3d22, 0, 0.39, -0.6, 0, 0, 0, 0.8, 0.76, 0.38),
      part(box, 0x5c3d22, 0, 0.39, 0.7, 0, 0, 0, 0.8, 0.76, 0.06),
      part(box, 0x4e331d, -0.38, 0.45, 0.1, 0, 0, 0, 0.04, 0.6, 1.0),
    ]);
    const boardFrame = merge([
      part(box, 0x5c4a36, 0, 1.6, 0, 0, 0, 0, 0.05, 1.35, 3.4),
      part(box, 0x5c4a36, 0.08, 0.95, 0, 0, 0, 0, 0.12, 0.04, 3.2),
    ]);
    const mat = lambert({ vertexColors: true });
    this.furnMat = mat;
    const tmp = new THREE.Object3D();
    for (const r of this.rooms) {
      const grp = new THREE.Group();
      r.group = grp;
      r.desks = [];
      const desks = new THREE.InstancedMesh(this.deskGeo, mat, DESKS_LOCAL.length);
      const chairs = new THREE.InstancedMesh(this.chairGeo, mat, DESKS_LOCAL.length);
      DESKS_LOCAL.forEach((d, k) => {
        const x = r.rx + d.lx, z = r.rz + d.lz;
        tmp.position.set(x, 0, z); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
        desks.setMatrixAt(k, tmp.matrix);
        tmp.position.set(x + 0.62, 0, z); tmp.updateMatrix();
        chairs.setMatrixAt(k, tmp.matrix);
        const b = { x0: x - 0.3, x1: x + 0.3, z0: z - 0.5, z1: z + 0.5, room: r.index };
        this.furnBoxes.push(b);
        r.desks.push({ x, z, k });
      });
      desks.computeBoundingSphere(); chairs.computeBoundingSphere();
      grp.add(desks, chairs);
      // учительский стол и стул
      const td = new THREE.Mesh(tdeskGeo, mat);
      td.position.set(r.rx + 1.6, 0, r.rz + 4);
      grp.add(td);
      r.teacherDesk = { x: r.rx + 1.6, z: r.rz + 4 };
      this.furnBoxes.push({ x0: r.rx + 1.17, x1: r.rx + 2.03, z0: r.rz + 3.2, z1: r.rz + 4.8, room: r.index });
      const tc = new THREE.Mesh(this.chairGeo, mat);
      tc.position.set(r.rx + 0.85, 0, r.rz + 4); tc.rotation.y = Math.PI;
      grp.add(tc);
      // доска
      const frame = new THREE.Mesh(boardFrame, mat);
      frame.position.set(r.rx + 0.13, 0, r.rz + 4);
      grp.add(frame);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), lambert({ map: TX.blackboardTex(r.index) }));
      board.position.set(r.rx + 0.17, 1.6, r.rz + 4);
      board.rotation.y = Math.PI / 2;
      grp.add(board);
      this.scene.add(grp);
    }
  }

  // ---------- лампы ----------
  buildLamps() {
    const spots = [];
    // коридоры: вдоль осевых линий каждые 6 м
    for (let x = 3; x <= 54; x += 6) { spots.push([x, 9.5]); spots.push([x, 20.5]); }
    for (const x of [1.5, 28.5, 55.5]) for (const z of [3, 15, 27]) spots.push([x, z]);
    for (const x of [-9, -3]) for (const z of [11.5, 18.5]) spots.push([x, z]);
    spots.push([60, 26]);
    this.lampSpots = spots;
    const geo = new THREE.BoxGeometry(1.2, 0.06, 0.35);
    const mat = basic({ color: 0xfff4d8 });
    this.lampMat = mat;
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    const tmp = new THREE.Object3D();
    spots.forEach(([x, z], k) => {
      tmp.position.set(x, CFG.WALL_H - 0.03, z);
      tmp.rotation.y = (z === 9.5 || z === 20.5) ? 0 : Math.PI / 2;
      tmp.updateMatrix(); im.setMatrixAt(k, tmp.matrix);
    });
    im.computeBoundingSphere();
    this.scene.add(im);
    this.lampMesh = im;
    // лампы в кабинетах — часть группы кабинета (скрываются вместе с ним)
    for (const r of this.rooms) {
      const rim = new THREE.InstancedMesh(geo, mat, 2);
      [[r.rx + 4, r.rz + 2.7], [r.rx + 4, r.rz + 5.3]].forEach(([x, z], k) => {
        tmp.position.set(x, CFG.WALL_H - 0.03, z); tmp.rotation.y = Math.PI / 2;
        tmp.updateMatrix(); rim.setMatrixAt(k, tmp.matrix);
      });
      rim.computeBoundingSphere();
      r.group.add(rim);
    }
  }

  // ---------- шкафчики (в них можно спрятаться) ----------
  buildLockers() {
    const W = 0.62, D = 0.5, H = 1.95, T = 0.1;
    // стена и куда смотрит дверца (nx, nz)
    const spots = [
      [5, 8, 0, 1], [21, 8, 0, 1], [40, 8, 0, 1],          // коридор H1, северная стена
      [13, 22, 0, -1], [32, 22, 0, -1], [48, 22, 0, -1],   // коридор H2, южная стена
      [27, 4, 1, 0], [27, 26, 1, 0],                       // коридор V1
      [57, 4, -1, 0], [57, 15, -1, 0],                     // коридор V2
      [0, 3, 1, 0],                                        // коридор V0
    ];
    const bodyMat = lambert({ color: 0x3f4d49 });
    const doorMat = lambert({ map: TX.lockerTex() });
    const bodyGeo = new THREE.BoxGeometry(W, H, D);
    const doorGeo = new THREE.BoxGeometry(W - 0.04, H - 0.06, 0.03);
    doorGeo.translate((W - 0.04) / 2, 0, 0);
    this.lockers = [];
    for (const [wx, wz, nx, nz] of spots) {
      const cx = wx + nx * (T + D / 2), cz = wz + nz * (T + D / 2);
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      g.rotation.y = Math.atan2(nx, nz);              // локальная +z смотрит в коридор
      const body = new THREE.Mesh(bodyGeo, bodyMat); body.position.y = H / 2; g.add(body);
      const pivot = new THREE.Group(); pivot.position.set(-(W - 0.04) / 2, H / 2, D / 2 + 0.016); g.add(pivot);
      pivot.add(new THREE.Mesh(doorGeo, doorMat));
      this.scene.add(g);
      const hw = nx ? D / 2 : W / 2, hd = nz ? D / 2 : W / 2;
      const box = { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
      this.furnBoxes.push(box);
      this.lockers.push({
        x: cx, z: cz, nx, nz, pivot, box, angle: 0, target: 0,
        inside: { x: cx + nx * 0.05, z: cz + nz * 0.05 },  // где стоит игрок внутри
        front: { x: cx + nx * 0.75, z: cz + nz * 0.75 },   // точка перед дверцей
      });
    }
  }

  // дверца шкафчика: open — открыть, потом сама закроется через hold сек
  swingLocker(l, hold = 0.35) { l.target = 1.3; l.hold = hold; }

  // ---------- таблички ----------
  buildSigns() {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), basic({ map: TX.escapeSignTex() }));
    sign.position.set(this.escapeGap.x - 0.12, 2.65, (this.escapeGap.z0 + this.escapeGap.z1) / 2);
    sign.rotation.y = -Math.PI / 2;
    this.scene.add(sign);
    const plateGeo = new THREE.PlaneGeometry(0.36, 0.18);
    for (const r of this.rooms) {
      const p = new THREE.Mesh(plateGeo, lambert({ map: TX.roomPlateTex(r.num) }));
      // табличка на стене со стороны коридора, правее проёма
      const out = -r.inward;
      p.position.set(r.rx + DOOR_LX + 1.15, 1.75, r.doorWallZ + out * 0.115);
      p.rotation.y = out > 0 ? 0 : Math.PI;
      this.scene.add(p);
    }
  }

  // Видимость содержимого кабинетов: рисуем, только если игрок внутри
  // или дверь открыта и игрок не слишком далеко.
  updateRoomVisibility(px, pz) {
    for (const r of this.rooms) {
      const inside = px > r.rx && px < r.rx + ROOM_SIZE && pz > r.rz && pz < r.rz + ROOM_SIZE;
      const d = Math.hypot(px - r.door.x, pz - r.door.z);
      r.group.visible = inside || (r.door.angle > 0.01 && d < 30) || d < 1.5;
    }
  }
}
