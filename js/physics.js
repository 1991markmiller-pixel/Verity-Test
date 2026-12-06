// Простые столкновения: круг игрока против прямоугольников (стены, парты, двери).
// Прямоугольник: { x0, x1, z0, z1, off? }  (off = true → временно выключен)

export function collideCircle(pos, r, boxes) {
  for (let it = 0; it < 3; it++) {
    let moved = false;
    for (let k = 0; k < boxes.length; k++) {
      const b = boxes[k];
      if (b.off) continue;
      if (pos.x < b.x0 - r || pos.x > b.x1 + r || pos.z < b.z0 - r || pos.z > b.z1 + r) continue;
      const cx = Math.max(b.x0, Math.min(pos.x, b.x1));
      const cz = Math.max(b.z0, Math.min(pos.z, b.z1));
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), push = (r - d) / d;
        pos.x += dx * push; pos.z += dz * push;
      } else {
        // центр внутри прямоугольника — выталкиваем по ближайшей стороне
        const l = pos.x - b.x0, rr = b.x1 - pos.x, t = pos.z - b.z0, bb = b.z1 - pos.z;
        const m = Math.min(l, rr, t, bb);
        if (m === l) pos.x = b.x0 - r; else if (m === rr) pos.x = b.x1 + r;
        else if (m === t) pos.z = b.z0 - r; else pos.z = b.z1 + r;
      }
      moved = true;
    }
    if (!moved) break;
  }
}

// Пересекает ли отрезок прямоугольник (расширенный на e)
export function segHitsBox(ax, az, bx, bz, b, e = 0) {
  const x0 = b.x0 - e, x1 = b.x1 + e, z0 = b.z0 - e, z1 = b.z1 + e;
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  if (Math.abs(dx) < 1e-9) { if (ax < x0 || ax > x1) return false; }
  else {
    let ta = (x0 - ax) / dx, tb = (x1 - ax) / dx;
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) { if (az < z0 || az > z1) return false; }
  else {
    let ta = (z0 - az) / dz, tb = (z1 - az) / dz;
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

export function lineClear(ax, az, bx, bz, boxes, e = 0) {
  for (let k = 0; k < boxes.length; k++) {
    const b = boxes[k];
    if (b.off) continue;
    if (segHitsBox(ax, az, bx, bz, b, e)) return false;
  }
  return true;
}
