// Процедурные текстуры: всё рисуется на маленьких canvas, без файлов.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function toTexture(c, { repeat = true, smooth = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 1;
  return t;
}

function speckle(g, w, h, r, n, colors) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(r() * colors.length) | 0];
    g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1);
  }
}

// Плитка в коридоре (текстура = 2×2 м, плитки по 0.5 м)
export function corridorFloorTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = rng(11);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#6e6c64' : '#5a5953';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
  speckle(g, 64, 64, r, 500, ['#4a4944', '#7c7a72', '#66645d', '#53524c']);
  g.fillStyle = '#3c3b37';
  for (let i = 0; i < 4; i++) { g.fillRect(i * 16, 0, 1, 64); g.fillRect(0, i * 16, 64, 1); }
  return toTexture(c);
}

// Линолеум «под дерево» в кабинетах (2×2 м)
export function roomFloorTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = rng(23);
  const tones = ['#6b4c30', '#5f432a', '#735236', '#664829'];
  for (let y = 0; y < 8; y++) {
    const off = (r() * 64) | 0;
    g.fillStyle = tones[y % tones.length];
    g.fillRect(0, y * 8, 64, 8);
    g.fillStyle = '#3d2b1a';
    g.fillRect(0, y * 8, 64, 1);
    g.fillRect(off, y * 8, 1, 8);
  }
  speckle(g, 64, 64, r, 300, ['#54391f', '#7d5a3b', '#5a3f26']);
  return toTexture(c);
}

// Стена: 1 м по ширине × вся высота стены. Низ — крашеная панель, верх — обои.
export function wallTex(lower = '#3e5a52', upper = '#a19c80', stripe = '#2a3c37') {
  const c = canvas(32, 128), g = c.getContext('2d'), r = rng(37);
  g.fillStyle = upper; g.fillRect(0, 0, 32, 128);
  g.fillStyle = 'rgba(0,0,0,0.07)';
  for (let x = 0; x < 32; x += 8) g.fillRect(x, 0, 3, 88);
  speckle(g, 32, 88, r, 160, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)']);
  // нижняя панель ~1 м
  g.fillStyle = lower; g.fillRect(0, 88, 32, 40);
  speckle(g, 32, 40, r, 80, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.06)']);
  g.fillStyle = stripe; g.fillRect(0, 86, 32, 3);
  g.fillStyle = '#1d1f1c'; g.fillRect(0, 124, 32, 4); // плинтус
  return toTexture(c);
}

// Потолок (2×2 м, плитки по 1 м)
export function ceilingTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = rng(51);
  g.fillStyle = '#b5b2a6'; g.fillRect(0, 0, 64, 64);
  speckle(g, 64, 64, r, 400, ['#9d9a8f', '#c4c1b5', '#8f8c82']);
  g.fillStyle = '#7a776d';
  g.fillRect(0, 0, 64, 1); g.fillRect(0, 32, 64, 1);
  g.fillRect(0, 0, 1, 64); g.fillRect(32, 0, 1, 64);
  return toTexture(c);
}

// Доска с меловыми надписями
export function blackboardTex(seed = 1) {
  const c = canvas(128, 48), g = c.getContext('2d'), r = rng(seed * 97 + 5);
  g.fillStyle = '#26402f'; g.fillRect(0, 0, 128, 48);
  speckle(g, 128, 48, r, 300, ['#2e4a37', '#1f3628', '#34523e']);
  const lines = [
    ['cat = кошка', 'dog = собака', 'sun = солнце'],
    ['Monday', 'window = окно', 'to forget'],
    ['always', 'yesterday', 'weather'],
    ['school', 'teacher', 'happy'],
  ][seed % 4];
  g.fillStyle = 'rgba(225,232,220,0.85)';
  g.font = 'bold 9px monospace';
  lines.forEach((t, i) => g.fillText(t, 6 + (r() * 10 | 0), 13 + i * 12));
  g.strokeStyle = 'rgba(225,232,220,0.4)';
  g.beginPath(); g.moveTo(90, 8); g.lineTo(120, 40); g.moveTo(120, 8); g.lineTo(96, 30); g.stroke();
  return toTexture(c, { repeat: false });
}

// Дверь кабинета
export function doorTex() {
  const c = canvas(32, 64), g = c.getContext('2d'), r = rng(71);
  g.fillStyle = '#7b5734'; g.fillRect(0, 0, 32, 64);
  speckle(g, 32, 64, r, 150, ['#6a4a2b', '#86613c']);
  g.strokeStyle = '#4e351e'; g.lineWidth = 1;
  g.strokeRect(3.5, 3.5, 25, 57);
  g.strokeRect(6.5, 34.5, 19, 22);
  // окошко
  g.fillStyle = '#2a3440'; g.fillRect(8, 8, 16, 18);
  g.fillStyle = '#4a5a68'; g.fillRect(9, 9, 6, 8);
  g.fillStyle = '#4e351e'; g.fillRect(15, 8, 1, 18);
  return toTexture(c, { repeat: false });
}

// Металлическая дверь выхода
export function escapeDoorTex() {
  const c = canvas(32, 64), g = c.getContext('2d'), r = rng(73);
  g.fillStyle = '#5a6066'; g.fillRect(0, 0, 32, 64);
  speckle(g, 32, 64, r, 200, ['#4b5055', '#686e74', '#3f4347']);
  g.fillStyle = '#3a3e42';
  g.fillRect(2, 30, 28, 3);
  g.fillStyle = '#b8a040'; g.fillRect(4, 20, 24, 4);
  g.fillStyle = '#222'; for (let x = 4; x < 28; x += 4) g.fillRect(x, 20, 2, 4);
  return toTexture(c, { repeat: false });
}

// Табличка ESCAPE
export function escapeSignTex() {
  const c = canvas(128, 32), g = c.getContext('2d');
  g.fillStyle = '#0d1a0f'; g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#3cff6a';
  g.font = 'bold 22px monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ESCAPE', 64, 17);
  g.strokeStyle = '#3cff6a'; g.strokeRect(1.5, 1.5, 125, 29);
  return toTexture(c, { repeat: false, smooth: true });
}

// Табличка с номером кабинета
export function roomPlateTex(num) {
  const c = canvas(32, 16), g = c.getContext('2d');
  g.fillStyle = '#d8d2b8'; g.fillRect(0, 0, 32, 16);
  g.fillStyle = '#222';
  g.font = 'bold 11px monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 16, 9);
  return toTexture(c, { repeat: false });
}

// Стрелка к выходу (рисуется вправо)
export function arrowTex() {
  const c = canvas(32, 32), g = c.getContext('2d');
  g.fillStyle = '#3cff6a';
  g.beginPath();
  g.moveTo(2, 12); g.lineTo(18, 12); g.lineTo(18, 4); g.lineTo(30, 16);
  g.lineTo(18, 28); g.lineTo(18, 20); g.lineTo(2, 20); g.closePath();
  g.fill();
  return toTexture(c, { repeat: false });
}

// Лицо доброй Verity — смайлик
export function goodFaceTex() {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#e6c41f'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#111';
  g.beginPath(); g.ellipse(44, 46, 8, 9, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(84, 46, 8, 9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.arc(64, 58, 34, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
  return toTexture(c, { repeat: false, smooth: true });
}

// Лицо злой Verity: впалые глаза, огромная зубастая улыбка
export function evilFaceTex() {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#cdb53c'; g.fillRect(0, 0, 128, 128);
  // тени впадин
  const sock = (x) => {
    const gr = g.createRadialGradient(x, 44, 2, x, 44, 16);
    gr.addColorStop(0, '#0a0805'); gr.addColorStop(0.45, '#2a220c'); gr.addColorStop(1, 'rgba(120,100,30,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, 44, 16, 14, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d8d0a0'; g.fillRect(x - 1, 43, 2, 2); // крошечный блик
  };
  sock(42); sock(86);
  // нос — две точки
  g.fillStyle = '#4a3c12'; g.fillRect(60, 62, 2, 3); g.fillRect(66, 62, 2, 3);
  // огромная улыбка
  g.fillStyle = '#2a0a05';
  g.beginPath();
  g.moveTo(14, 72); g.quadraticCurveTo(64, 82, 114, 72);
  g.quadraticCurveTo(104, 118, 64, 120); g.quadraticCurveTo(24, 118, 14, 72);
  g.fill();
  // зубы
  g.fillStyle = '#efe8cf';
  for (let i = 0; i < 12; i++) {
    const x = 20 + i * 7.6;
    const top = 74 + Math.abs(i - 5.5) * 0.7;
    g.fillRect(x, top, 6, 14);
    g.fillRect(x + 1, 102 - Math.abs(i - 5.5) * 1.6, 5, 10);
  }
  g.strokeStyle = '#5a4a18'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(10, 70); g.quadraticCurveTo(64, 80, 118, 70); g.stroke();
  // морщины-щёки
  g.beginPath(); g.moveTo(10, 66); g.quadraticCurveTo(6, 84, 14, 96); g.stroke();
  g.beginPath(); g.moveTo(118, 66); g.quadraticCurveTo(122, 84, 114, 96); g.stroke();
  return toTexture(c, { repeat: false, smooth: true });
}

// Рёбра на груди злой Verity
export function ribsTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#c9b13a'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#8f7c22'; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const y = 14 + i * 9;
    g.beginPath(); g.moveTo(10, y); g.quadraticCurveTo(20, y + 6, 30, y + 2); g.stroke();
    g.beginPath(); g.moveTo(54, y); g.quadraticCurveTo(44, y + 6, 34, y + 2); g.stroke();
  }
  g.fillStyle = '#a8932c'; g.fillRect(31, 6, 2, 50);
  return toTexture(c, { repeat: true });
}

// Экран компьютера (своя текстура у каждого компьютера)
// Дверца шкафчика: крашеный металл, щели-вентиляция сверху
export function lockerTex() {
  const c = canvas(32, 96);
  const g = c.getContext('2d');
  const r = rng(77);
  g.fillStyle = '#4c5d58'; g.fillRect(0, 0, 32, 96);
  speckle(g, 32, 96, r, 260, ['#56685f', '#43524d', '#5c6b62', '#3a4743']);
  g.fillStyle = '#2b3532'; g.fillRect(0, 0, 32, 2); g.fillRect(0, 94, 32, 2); g.fillRect(0, 0, 2, 96); g.fillRect(30, 0, 2, 96);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#0c0f0e'; g.fillRect(7, 10 + i * 4, 18, 2); g.fillStyle = '#6e7f76'; g.fillRect(7, 12 + i * 4, 18, 1); }
  g.fillStyle = '#9a9a8a'; g.fillRect(24, 50, 3, 8);           // ручка
  g.fillStyle = '#6b4a2e'; for (let i = 0; i < 14; i++) g.fillRect((r() * 30) | 0, 60 + ((r() * 34) | 0), 2, 1); // ржавчина
  return toTexture(c, { repeat: false });
}

export function makeScreen() {
  const c = canvas(64, 48);
  const tex = toTexture(c, { repeat: false });
  const g = c.getContext('2d');
  let lastKey = '';
  const draw = (state, t = 0) => {
    const key = state === 'glitch' ? Math.random() : state + (state === 'idle' ? Math.floor(t * 2) % 2 : '');
    if (key === lastKey) return;
    lastKey = key;
    if (state === 'idle') {
      g.fillStyle = '#0b2a5a'; g.fillRect(0, 0, 64, 48);
      g.fillStyle = '#9fd0ff'; g.font = 'bold 12px monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('TEST', 32, 18);
      g.font = '8px monospace';
      g.fillText('ENGLISH', 32, 32);
      if (Math.floor(t * 2) % 2) g.fillRect(44, 36, 5, 2);
    } else if (state === 'busy') {
      g.fillStyle = '#10203a'; g.fillRect(0, 0, 64, 48);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) g.fillRect(6, 8 + i * 9, 20 + ((i * 13) % 30), 3);
    } else if (state === 'pass') {
      g.fillStyle = '#0c3a18'; g.fillRect(0, 0, 64, 48);
      g.strokeStyle = '#5dff8a'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(18, 24); g.lineTo(28, 34); g.lineTo(46, 12); g.stroke();
    } else if (state === 'fail') {
      g.fillStyle = '#4a0a0a'; g.fillRect(0, 0, 64, 48);
      g.strokeStyle = '#ff4a4a'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(20, 10); g.lineTo(44, 38); g.moveTo(44, 10); g.lineTo(20, 38); g.stroke();
    } else if (state === 'glitch') {
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `hsl(${(Math.random() * 360) | 0},80%,${30 + Math.random() * 40}%)`;
        g.fillRect(0, (Math.random() * 48) | 0, 64, 1 + (Math.random() * 4 | 0));
      }
    }
    tex.needsUpdate = true;
  };
  return { tex, draw };
}
