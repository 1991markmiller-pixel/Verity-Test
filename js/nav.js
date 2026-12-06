// Навигационный граф: заранее расставленные точки + поиск пути A*.
// Verity ходит только по этим точкам — сквозь стены и мебель не проходит.
import { CORRIDORS, DOOR_LX } from './map.js';
import { lineClear, segHitsBox } from './physics.js';

const ROOM_NODES = [];
for (const lx of [2.65, 4.85, DOOR_LX]) for (const lz of [1, 3, 5, 7]) ROOM_NODES.push([lx, lz]);

export class NavGraph {
  constructor(level) {
    this.level = level;
    this.nodes = [];
    const add = (x, z, room = -1) => {
      for (const n of this.nodes) if (Math.hypot(n.x - x, n.z - z) < 0.7) return n;
      const n = { id: this.nodes.length, x, z, room, edges: [] };
      this.nodes.push(n);
      return n;
    };
    // коридоры: осевые линии
    const H1 = 9.5, H2 = 20.5, VX = [1.5, 28.5, 55.5];
    for (let x = 1.5; x <= 55.5; x += 3) { add(x, H1); add(x, H2); }
    for (const x of VX) for (const z of [1.5, 4.5, 7, 12, 15, 18, 23, 26, 28.5]) add(x, z);
    // холл
    for (const x of [-10.5, -7.5, -4.5, -1.5]) for (const z of [9.5, 12.5, 15.5, 18.5, 20.5]) add(x, z);
    // двери: точка снаружи на оси коридора
    for (const r of level.rooms) {
      const cz = r.side === 'N' ? r.doorWallZ - 1.5 : r.doorWallZ + 1.5;
      r.navOutside = add(r.rx + DOOR_LX, cz);
    }
    // кабинеты
    for (const r of level.rooms) {
      r.navNodes = [];
      for (const [lx, lz] of ROOM_NODES) r.navNodes.push(add(r.rx + lx, r.rz + lz, r.index));
    }
    // точка у двери ESCAPE (для стрелок)
    this.escapeNode = add(55.5, 25.75);

    // рёбра: соседние точки с прямой видимостью (стены и мебель расширены)
    const blockers = [...level.wallBoxes, ...level.furnBoxes];
    const N = this.nodes.length;
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
      const A = this.nodes[a], B = this.nodes[b];
      const d = Math.hypot(A.x - B.x, A.z - B.z);
      if (d > 3.4) continue;
      if (!lineClear(A.x, A.z, B.x, B.z, blockers, 0.28)) continue;
      // проходит ли ребро через дверь
      let door = null;
      for (const dr of level.doors) {
        if (dr.escape) continue;
        if (segHitsBox(A.x, A.z, B.x, B.z, dr.box, 0)) { door = dr; break; }
      }
      A.edges.push({ to: b, cost: d, door });
      B.edges.push({ to: a, cost: d, door });
    }
  }

  nearest(x, z, needSight = true, corridorOnly = false) {
    let best = null, bd = Infinity;
    const src = corridorOnly ? this.nodes.filter(n => n.room < 0) : this.nodes;
    const list = src.map(n => [n, (n.x - x) ** 2 + (n.z - z) ** 2]).sort((p, q) => p[1] - q[1]);
    for (let k = 0; k < Math.min(list.length, 12); k++) {
      const [n, d2] = list[k];
      if (!needSight || lineClear(x, z, n.x, n.z, this.level.wallBoxes, 0.05)) return n;
      if (d2 < bd) { bd = d2; best = n; }
    }
    return best || list[0][0];
  }

  // A*: возвращает массив { node, door } от start до goal (start не входит)
  path(startId, goalId, corridorOnly = false) {
    if (startId === goalId) return [];
    const N = this.nodes.length;
    const g = new Float32Array(N).fill(Infinity);
    const f = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const cameDoor = new Array(N).fill(null);
    const closed = new Uint8Array(N);
    const goal = this.nodes[goalId];
    const h = (n) => Math.hypot(n.x - goal.x, n.z - goal.z);
    const open = [startId];
    g[startId] = 0; f[startId] = h(this.nodes[startId]);
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const cur = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (cur === goalId) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      for (const e of this.nodes[cur].edges) {
        if (closed[e.to]) continue;
        if (corridorOnly && this.nodes[e.to].room >= 0 && e.to !== goalId) continue;
        const ng = g[cur] + e.cost + (e.door && !e.door.isOpen ? 1.5 : 0);
        if (ng < g[e.to]) {
          g[e.to] = ng; f[e.to] = ng + h(this.nodes[e.to]);
          came[e.to] = cur; cameDoor[e.to] = e.door;
          open.push(e.to);
        }
      }
    }
    if (came[goalId] < 0) return null;
    const out = [];
    for (let c = goalId; c !== startId; c = came[c]) out.push({ node: this.nodes[c], door: cameDoor[c] });
    return out.reverse();
  }

  // Расстояния по графу от точки (для стрелок к выходу), только коридоры
  distancesFrom(id) {
    const N = this.nodes.length;
    const dist = new Float32Array(N).fill(Infinity);
    dist[id] = 0;
    const q = [id];
    while (q.length) {
      let bi = 0;
      for (let k = 1; k < q.length; k++) if (dist[q[k]] < dist[q[bi]]) bi = k;
      const cur = q[bi]; q[bi] = q[q.length - 1]; q.pop();
      for (const e of this.nodes[cur].edges) {
        if (this.nodes[e.to].room >= 0) continue;
        const nd = dist[cur] + e.cost;
        if (nd < dist[e.to]) { dist[e.to] = nd; q.push(e.to); }
      }
    }
    return dist;
  }
}

export { CORRIDORS };
