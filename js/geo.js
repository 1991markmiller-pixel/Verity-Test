// Помощники для сборки низкополигональных моделей из примитивов.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

// Покрасить геометрию в один цвет (вершинные цвета)
export function colorize(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// Деталь: копия геометрии с цветом, сдвигом, поворотом, масштабом
export function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = colorize(geo.clone(), color);
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  return g;
}

// Склеить несколько неиндексированных геометрий в одну
export function merge(geos) {
  const names = ['position', 'normal', 'uv', 'color'];
  const sizes = { position: 3, normal: 3, uv: 2, color: 3 };
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const sz = sizes[name];
    const arr = new Float32Array(total * sz);
    let off = 0;
    for (const g of geos) {
      const a = g.attributes[name];
      const n = g.attributes.position.count;
      if (a) arr.set(a.array, off * sz);
      else if (name === 'color') arr.fill(1, off * sz, (off + n) * sz);
      off += n;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
  }
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

// Собиратель прямоугольников с «мировыми» UV (для стен, пола, потолка)
export class QuadBuilder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; }
  quad(a, b, c, d, n, ua, ub, uc, ud) {
    // a,b,c,d — по кругу; треугольники a-b-c и a-c-d
    for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(u[0], u[1]);
    }
  }
  // Коробка стены: u — метры вдоль стены, v — высота / H
  wallBox(x0, x1, y0, y1, z0, z1, H, only = null) {
    const v0 = y0 / H, v1 = y1 / H;
    const want = (f) => !only || only === f;
    // +X
    if (want('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [-z1, v0], [-z0, v0], [-z0, v1], [-z1, v1]);
    // -X
    if (want('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [z0, v0], [z1, v0], [z1, v1], [z0, v1]);
    // +Z
    if (want('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [x0, v0], [x1, v0], [x1, v1], [x0, v1]);
    // -Z
    if (want('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [-x1, v0], [-x0, v0], [-x0, v1], [-x1, v1]);
    // низ (виден у перемычек над дверями)
    if (!only) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
  }
  // Горизонтальный прямоугольник (пол: up=true, потолок: up=false). scale — метров на текстуру
  flat(x0, x1, z0, z1, y, up, scale = 2) {
    const s = 1 / scale;
    if (up) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0 * s, -z1 * s], [x1 * s, -z1 * s], [x1 * s, -z0 * s], [x0 * s, -z0 * s]);
    else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}
