// Verity's Tests — главный файл: сцена, игровой цикл, состояния игры.
import * as THREE from 'three';
import { CFG, RES } from './config.js';
import { Level, R_CORR, DESKS_LOCAL } from './map.js';
import { NavGraph } from './nav.js';
import { AudioSys } from './audio.js';
import { Player } from './player.js';
import { Verity } from './verity.js';
import { Quiz, tierForComputer } from './quiz.js';
import { UI, fmtTime } from './ui.js';
import { setSnapResolution, lambert, basic } from './psx.js';
import { part, merge } from './geo.js';
import { lineClear } from './physics.js';
import * as TX from './textures.js';
import { ITEMS, WorldItems, ThrownCat, notebookIcon } from './items.js';
import { Hamster } from './npcs.js';
import { Cutscenes, ENDING_TITLES } from './cutscenes.js';
import { Dialog, VERITY_TALK } from './dialog.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const $ = (id) => document.getElementById(id);

// ---------- настройки (хранятся в localStorage) ----------
const settings = Object.assign(
  { volume: 80, sens: 6, bright: 100, quality: 'retro' },
  (() => { try { return JSON.parse(localStorage.getItem('verity_settings') || '{}'); } catch (e) { return {}; } })(),
);
const saveSettings = () => { try { localStorage.setItem('verity_settings', JSON.stringify(settings)); } catch (e) { /* нет доступа */ } };
let sessionBest = null;

// ---------- рендер ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const FOG = 0x16150f;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 6, 25);
const camera = new THREE.PerspectiveCamera(72, 4 / 3, 0.05, 40);
scene.add(camera);

const amb = new THREE.AmbientLight(0xc8c2b0, 0.75);
const hemi = new THREE.HemisphereLight(0xfff0d0, 0x3b3428, 1.1);
const plight = new THREE.PointLight(0xffe2b8, 7, 10, 1.4);
scene.add(amb, hemi, plight);
const LIGHTS = [[amb, 0.75], [hemi, 1.1], [plight, 7]];

// фонарик (после того как погас свет). Не в инвентаре, включается клавишей F.
const flashlight = new THREE.SpotLight(0xfff0d8, 0, 22, 0.5, 0.55, 1.2);
flashlight.position.set(0.18, -0.12, 0);
const flashTarget = new THREE.Object3D();
flashTarget.position.set(0.05, -0.3, -5);
camera.add(flashlight, flashTarget);
flashlight.target = flashTarget;

let resOverride = null;
function resize() {
  const h = resOverride || RES[settings.quality] || RES.retro;
  const w = Math.round(h * window.innerWidth / window.innerHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  setSnapResolution(w, h);
}
window.addEventListener('resize', resize);
function applySettings() {
  canvas.style.filter = `brightness(${settings.bright / 100})`;
  audio.setVolume(settings.volume / 100);
  resize();
}

// ---------- мир ----------
const audio = new AudioSys();
const level = new Level(scene);
const nav = new NavGraph(level);
const player = new Player(camera, level, audio);
const verity = new Verity(scene, level, nav, audio);
const quiz = new Quiz(audio);
const dialog = new Dialog(audio);
const ui = new UI();
const worldItems = new WorldItems();
const hamster = new Hamster(scene, level, nav, audio);
const NOTEBOOK_ICON = notebookIcon();
let cats = [];

// компьютер: общая геометрия корпуса
const boxG = new THREE.BoxGeometry(1, 1, 1);
const pcGeo = merge([
  part(boxG, 0xcfc8b0, -0.08, 0.955, 0, 0, 0, 0, 0.34, 0.36, 0.42),   // монитор
  part(boxG, 0xb5ae96, -0.17, 0.95, 0, 0, 0, 0, 0.2, 0.26, 0.3),      // задняя часть ЭЛТ
  part(boxG, 0xa8a18a, -0.08, 0.765, 0, 0, 0, 0, 0.2, 0.03, 0.22),    // подставка
  part(boxG, 0xd8d2bc, 0.15, 0.762, 0, 0, 0, 0, 0.16, 0.025, 0.42),   // клавиатура
  part(boxG, 0x3a3a3a, 0.15, 0.776, 0, 0, 0, 0, 0.12, 0.005, 0.38),   // клавиши
]);
const pcMat = lambert({ vertexColors: true });
const screenGeo = new THREE.PlaneGeometry(0.36, 0.27);
let computers = [];

// стрелки к выходу (появляются после 10-го компьютера)
const arrows = buildArrows();

function buildArrows() {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const mat = basic({ map: TX.arrowTex(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(0.9, 0.9);
  const dist = nav.distancesFrom(nav.escapeNode.id);
  const v = new THREE.Vector3();
  for (const n of nav.nodes) {
    if (n.room >= 0 || n === nav.escapeNode || !isFinite(dist[n.id])) continue;
    let best = null, bd = dist[n.id];
    for (const e of n.edges) {
      const m = nav.nodes[e.to];
      if (m.room >= 0) continue;
      if (dist[e.to] < bd - 0.01) { bd = dist[e.to]; best = m; }
    }
    if (!best) continue;
    let dx = best.x - n.x, dz = best.z - n.z;
    const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    const horiz = Math.abs(dx) > 0.9, vert = Math.abs(dz) > 0.9;
    if (!horiz && !vert) continue;
    for (const s of [1, -1]) {
      const px = vert ? n.x + s * 1.65 : n.x, pz = horiz ? n.z + s * 1.65 : n.z;
      const ix = vert ? n.x + s * 1.3 : n.x, iz = horiz ? n.z + s * 1.3 : n.z;
      if (level.regionAt(px, pz) === R_CORR || level.regionAt(ix, iz) !== R_CORR) continue;
      const a = new THREE.Mesh(geo, mat);
      a.position.set(vert ? n.x + s * 1.385 : n.x, 1.55, horiz ? n.z + s * 1.385 : n.z);
      a.rotation.y = horiz ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2);
      a.updateMatrix();
      v.set(1, 0, 0).applyEuler(a.rotation);
      if (v.x * dx + v.z * dz < 0) a.rotateZ(Math.PI);
      group.add(a);
      break;
    }
  }
  return group;
}

// катсцены концовок
const cut = new Cutscenes({
  scene, camera, level, nav, verity, audio, player, plight,
  setLights: (k) => setLights(k),
  hideNpcs: (h) => { hamster.model.visible = !h; },
});
const seenEndings = () => { try { return JSON.parse(sessionStorage.getItem('verity_seen') || '[]'); } catch (e) { return []; } };

// ---------- состояние партии ----------
const G = {
  mode: 'menu',     // menu | play | quiz | event | hamster | scream | cutscene | dead | end
  paused: false,
  time: 0,
  visited: 0, passed: 0, started: 0,
  timers: [],
  runNoiseT: 0,
  lightsOff: 0,
  screamT: 0,
  seatTarget: null,
  slot: 0,
  introPlayed: false,
};
const after = (sec, fn) => G.timers.push({ t: sec, fn });
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function setupRooms() {
  for (const c of computers) c.room.group.remove(c.group);
  computers = [];
  // раскладка: 6 комп+предмет, 4 комп, 4 предмет, 4 пустых
  const types = shuffle([
    ...Array(6).fill('pc+item'), ...Array(4).fill('pc'), ...Array(4).fill('item'), ...Array(4).fill('empty'),
  ]);
  level.rooms.forEach((r, i) => {
    r.content = types[i];
    r.itemSpot = null;
    if (r.content.startsWith('pc')) {
      const k = (Math.random() * DESKS_LOCAL.length) | 0;
      const desk = r.desks[k];
      const grp = new THREE.Group();
      grp.position.set(desk.x, 0, desk.z);
      grp.add(new THREE.Mesh(pcGeo, pcMat));
      const screen = TX.makeScreen();
      screen.draw('idle', 0);
      const sm = new THREE.Mesh(screenGeo, basic({ map: screen.tex }));
      sm.position.set(0.092, 0.96, 0); sm.rotation.y = Math.PI / 2;
      grp.add(sm);
      r.group.add(grp);
      computers.push({
        room: r, desk, group: grp, screen, state: 'idle',
        sx: desk.x + 0.1, sy: 0.96, sz: desk.z,
        seatX: desk.x + 0.78, seatZ: desk.z,
      });
      // место для предмета (Версия 2): та же или соседняя парта
      if (r.content === 'pc+item') {
        const nb = r.desks.filter(d => Math.abs(d.x - desk.x) + Math.abs(d.z - desk.z) <= 2.1 && d !== desk);
        const d2 = nb.length ? nb[(Math.random() * nb.length) | 0] : desk;
        r.itemSpot = { x: d2.x, y: 0.78, z: d2 === desk ? desk.z + 0.32 : d2.z };
      }
    } else if (r.content === 'item') {
      // парта у входа или учительский стол
      const nearDoor = r.desks.filter(d => d.x > r.rx + 5 && Math.abs(d.z - r.doorWallZ) < 3);
      r.itemSpot = Math.random() < 0.5 && nearDoor.length
        ? { x: nearDoor[0].x, y: 0.78, z: nearDoor[0].z }
        : { x: r.teacherDesk.x, y: 0.83, z: r.teacherDesk.z };
    }
  });
  // предметы: 6 энергетиков, 3 котика, 1 ручка — по кабинетам с местом под предмет
  worldItems.clear();
  const spots = shuffle(level.rooms.filter(r => r.itemSpot));
  const kinds = shuffle([...Array(6).fill('energy'), ...Array(3).fill('cat'), 'pen']);
  spots.forEach((r, i) => { if (kinds[i]) worldItems.spawn(kinds[i], r, r.itemSpot.x, r.itemSpot.y, r.itemSpot.z); });
}

function newGame() {
  audio.unlock();
  cut.cleanup();
  audio.stopMusic();
  audio.stopAll();
  document.body.classList.remove('cut');
  $('skipHint').classList.add('hidden');
  audio.startHum();
  level.resetDoors();
  level.escapeDoor.locked = true;
  arrows.visible = false;
  setupRooms();
  player.reset();
  verity.reset();
  hamster.reset();
  for (const c of cats) scene.remove(c.obj);
  cats = [];
  quiz.close();
  dialog.close();
  quiz.resetBank();
  Object.assign(G, {
    mode: 'play', time: 0, visited: 0, passed: 0, started: 0, timers: [],
    runNoiseT: 0, lightsOff: 0, screamT: 0, seatTarget: null, slot: 0, introPlayed: false,
    inv: [null, null, null], notebookGiven: false, dark: false, talked: false,
    locker: null, quizPc: null, beatT: 0,
  });
  player.hidden = null;
  $('lockerView').classList.add('hidden');
  setDanger(0);
  setFlash(false);
  refreshInv();
  setLights(1);
  resOverride = null; resize();
  $('black').style.opacity = 0; $('noise').style.opacity = 0;
  document.body.classList.remove('glitch');
  ui.hideScreens();
  ui.hudVisible(true);
  ui.clearMessages();
  ui.selectSlot(0);
  ui.setComputers(0, 0, CFG.COMPUTERS);
  ui.hint('Найди компьютеры в кабинетах. [WASD] Ходить, [Shift] Бежать', 5);
  after(1.0, () => { if (!G.introPlayed) { G.introPlayed = true; audio.intro({ x: verity.pos.x, y: 0.8, z: verity.pos.z }); } });
  lockPointer();
}

// k — яркость 0..1; после превращения школа тёмная (CFG.DARK)
function setLights(k) {
  const m = k * (G.dark ? CFG.DARK : 1);
  for (const [l, base] of LIGHTS) l.intensity = base * m;
  if (G.dark) plight.intensity = 0;
  level.lampMat.color.setScalar(m > 0.5 ? 1 : 0.08);
  audio.setHum(m > 0.5 ? 1 : 0);
  const fog = G.dark ? 0x040404 : FOG;
  scene.fog.color.setHex(fog); scene.background.setHex(fog);
  scene.fog.near = G.dark ? 3 : 6; scene.fog.far = G.dark ? 20 : 25;
}

function setFlash(on) {
  G.flashOn = on;
  flashlight.intensity = on ? CFG.FLASH_POWER : 0;
}

// ---------- захват мыши и пауза ----------
function lockPointer() {
  if (DEBUG) { G.paused = false; return; }
  G.paused = true;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => ui.show('resume'));
  } catch (e) { ui.show('resume'); }
  // страховка: если браузер молча не захватил мышь
  setTimeout(() => {
    if (G.paused && document.pointerLockElement !== canvas && ['play', 'quiz', 'event', 'hamster', 'talk', 'hide'].includes(G.mode)
      && $('pause').classList.contains('hidden')) ui.show('resume');
  }, 1500);
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    G.paused = false;
    ui.hideScreens();
  } else if (['play', 'quiz', 'event', 'hamster', 'talk', 'hide'].includes(G.mode)) {
    G.paused = true;
    ui.show('pause');
  }
});
document.addEventListener('pointerlockerror', () => {
  if (['play', 'quiz', 'event', 'hamster', 'talk', 'hide'].includes(G.mode)) ui.show('resume');
});
$('resume').addEventListener('click', () => lockPointer());

// ---------- взаимодействие ----------
const fwd3 = new THREE.Vector3();
function findInteract() {
  camera.getWorldDirection(fwd3);
  const ex = camera.position.x, ey = camera.position.y, ez = camera.position.z;
  let best = null, bestScore = Infinity;
  const consider = (obj, x, y, z, range) => {
    const dx = x - ex, dy = y - ey, dz = z - ez;
    const d = Math.hypot(dx, dy, dz);
    if (d > range) return;
    const cos = (dx * fwd3.x + dy * fwd3.y + dz * fwd3.z) / d;
    if (cos < 0.8) return;
    const score = d * (2 - cos);
    if (score < bestScore) { bestScore = score; best = obj; }
  };
  for (const d of level.doors) consider({ type: 'door', d }, d.x, 1.2, d.z, 2.4);
  // добрую Verity можно один раз за игру расспросить
  if (verity.phase === 'good' && !G.talked) consider({ type: 'verity' }, verity.pos.x, 0.5, verity.pos.z, 2.8);
  for (const c of computers) {
    if (!lineClear(ex, ez, c.sx + 0.25, c.sz, level.wallBoxes, 0)) continue;
    consider({ type: 'pc', c }, c.sx, c.sy, c.sz, 2.1);
  }
  for (const l of level.lockers) consider({ type: 'locker', l }, l.x, 1.2, l.z, 2.0);
  for (const it of worldItems.list) {
    if (!it.parent.visible) continue;
    if (!lineClear(ex, ez, it.x, it.z, level.wallBoxes, 0)) continue;
    consider({ type: 'item', it }, it.x, it.y + 0.08, it.z, 2.2);
  }
  return best;
}

function promptFor(it) {
  if (!it) return '';
  if (it.type === 'door') {
    if (it.d.escape) {
      if (it.d.locked) return `Выход закрыт. Компьютеры: ${G.visited}/${CFG.COMPUTERS}`;
      return '[E] Выбраться наружу';
    }
    return it.d.isOpen ? '[E] Закрыть дверь' : '[E] Открыть дверь';
  }
  if (it.type === 'pc') return it.c.state === 'idle' ? (it.c.partial ? '[E] Продолжить тест' : '[E] Пройти тест') : 'Тест уже пройден';
  if (it.type === 'verity') return '[E] Поговорить';
  if (it.type === 'locker') return '[E] Спрятаться в шкафчик';
  if (it.type === 'item') return ITEMS[it.it.type].take;
  return '';
}

function interact() {
  if (G.mode !== 'play' || G.paused) return;
  const it = findInteract();
  if (!it) return;
  if (it.type === 'door') {
    const d = it.d;
    if (d.escape) {
      if (d.locked) { ui.toast(`Выход закрыт. Компьютеры: ${G.visited}/${CFG.COMPUTERS}`); return; }
      finishGame();
      return;
    }
    if (d.isOpen) {
      // не закрываем дверь, если игрок стоит в проёме
      const b = d.box, r = CFG.PLAYER_R;
      if (player.pos.x > b.x0 - r && player.pos.x < b.x1 + r && player.pos.z > b.z0 - r && player.pos.z < b.z1 + r) return;
    }
    level.setDoor(d, !d.isOpen);
    audio.doorCreak({ x: d.x, y: 1.2, z: d.z }, false);
    verity.hear({ x: d.x, z: d.z }, CFG.NOISE_DOOR);
  } else if (it.type === 'verity') {
    startTalk();
  } else if (it.type === 'locker') {
    hideIn(it.l);
  } else if (it.type === 'pc') {
    if (it.c.state !== 'idle') return;
    startComputer(it.c);
  } else if (it.type === 'item') {
    const slot = freeSlot();
    if (slot < 0) { ui.toast('Инвентарь полон'); return; }
    G.inv[slot] = it.it.type;
    worldItems.remove(it.it);
    audio.pickup();
    refreshInv();
  }
}

// ---------- инвентарь ----------
function freeSlot() {
  if (!G.inv[G.slot]) return G.slot;
  return G.inv.indexOf(null);
}
function refreshInv() { ui.setInventory(G.inv, ITEMS, NOTEBOOK_ICON); }

function useItem() {
  const type = G.inv[G.slot];
  if (!type) return;
  if (type === 'energy') {
    G.inv[G.slot] = null;
    player.stamina = 100; player.runLocked = false; player.tiredTimer = 0;
    player.boost = 10;
    audio.gulp();
  } else if (type === 'cat') {
    G.inv[G.slot] = null;
    camera.getWorldDirection(fwd3);
    const from = camera.position.clone().addScaledVector(fwd3, 0.5);
    from.y -= 0.2;
    cats.push(new ThrownCat(scene, from, fwd3.clone()));
    audio.meow({ x: from.x, y: from.y, z: from.z });
  } else if (type === 'pen') {
    ui.toast('Ручка. Нужна для тетради');
  } else if (type === 'notebook') {
    ui.toast('Нажми Q, чтобы записать имя в тетрадь');
  }
  refreshInv();
}

function useNotebook() {
  if (!G.inv.includes('notebook')) return;
  if (!G.inv.includes('pen')) { ui.toast('Нечем писать… Где-то здесь должна быть ручка', 3); return; }
  finishGame('secret');
}

// При 10 засчитанных из 10: инвентарь очищается (кроме ручки), появляется тетрадь
function giveNotebook() {
  G.notebookGiven = true;
  G.inv = G.inv.map(t => (t === 'pen' ? 'pen' : null));
  G.inv[G.inv.indexOf(null)] = 'notebook';
  refreshInv();
  ui.toast('В инвентаре появилась тетрадь…', 4);
}

function itemPrompt() {
  const t = G.inv[G.slot];
  return t ? ITEMS[t].use : '';
}

// ---------- разговор с доброй Verity (один раз за игру) ----------
function startTalk() {
  G.mode = 'talk';
  G.talked = true; // возобновить разговор нельзя
  player.seated = { lookX: verity.pos.x, lookY: 0.55, lookZ: verity.pos.z, sit: false };
  ui.clearMessages();
  dialog.open(VERITY_TALK, () => {
    if (G.mode !== 'talk') return;
    player.seated = null;
    G.mode = 'play';
  });
}

// ---------- опасность за компьютером ----------
function setDanger(k) {
  const q = $('quiz');
  q.style.setProperty('--danger', k.toFixed(2));
  q.classList.toggle('danger', k > 0);
}

// ---------- шкафчики ----------
// Правило: спрятался незаметно — Verity пройдёт мимо.
// Видела, как ты залез, — придёт и вытащит.
function hideIn(l) {
  G.mode = 'hide';
  G.locker = l;
  const seen = verity.phase === 'evil' && verity.canSee(player.pos, verity.sight);
  player.hidden = { seen, front: l.front };
  if (seen) verity.setTarget(l.front);
  G.seatTarget = { x: l.inside.x, z: l.inside.z };
  player.seated = { lookX: l.x + l.nx * 4, lookY: CFG.EYE - 0.1, lookZ: l.z + l.nz * 4, sit: false };
  level.swingLocker(l, 0.25);
  audio.locker();
  ui.clearMessages();
  // изнутри дверцу не рисуем — смотрим сквозь щели (их рисует экран поверх)
  after(0.45, () => { if (G.locker === l) { $('lockerView').classList.remove('hidden'); l.pivot.visible = false; } });
}

function leaveLocker(silent = false) {
  const l = G.locker;
  if (!l) return;
  G.locker = null;
  l.pivot.visible = true;
  player.hidden = null;
  player.seated = null;
  G.seatTarget = null;
  player.pos.set(l.front.x - l.nx * 0.15, 0, l.front.z - l.nz * 0.15);
  $('lockerView').classList.add('hidden');
  if (!silent) { level.swingLocker(l, 0.3); audio.locker(); G.mode = 'play'; }
}

// ---------- Хомяк ----------
function startHamsterTalk() {
  G.mode = 'hamster';
  player.seated = { lookX: hamster.pos.x, lookY: 0.5, lookZ: hamster.pos.z, sit: false };
  ui.clearMessages();
  quiz.open({
    head: 'ХОМЯК', cls: 'hamster', noSummary: true,
    questions: [hamster.question()],
    onAnswer: () => {},
    onDone: (good) => {
      if (G.mode !== 'hamster') return;
      quiz.close();
      player.seated = null;
      G.mode = 'play';
      const stealable = G.inv.map((t, i) => [t, i]).filter(([t]) => t && t !== 'pen' && t !== 'notebook');
      const res = hamster.answered(good === 1, stealable.length > 0);
      verity.hear(hamster.pos, CFG.NOISE_HAMSTER);
      if (res === 'seed') {
        player.stamina = Math.min(100, player.stamina + 35);
        audio.seed();
        ui.toast('Хомяк дарит семечку! (+выносливость)');
      } else if (res === 'sad') {
        ui.toast('Хомяк обиженно пищит и уходит…');
      } else {
        const [type, i] = stealable[(Math.random() * stealable.length) | 0];
        G.inv[i] = null; hamster.item = type;
        refreshInv();
        ui.toast(`Хомяк утащил ${ITEMS[type].name}! Догони его!`, 3, true);
      }
    },
  });
}

function startComputer(c) {
  G.mode = 'quiz';
  // вернулся к недорешённому тесту — продолжаем с того же вопроса
  const part = c.partial; c.partial = null;
  if (!part) G.started++;
  const n = part ? part.number : G.started;
  const first = n === 1;
  let qs = part ? part.questions : quiz.makeQuestions(tierForComputer(n), first ? 2 : 3);
  if (first && !part) qs.push({ prompt: '', word: '', options: ['', ''], correct: -1 });
  c.state = 'busy'; c.screen.draw('busy');
  G.quizPc = c;
  G.seatTarget = { x: c.seatX, z: c.seatZ };
  player.seated = { lookX: c.sx, lookY: c.sy, lookZ: c.sz };
  ui.clearMessages();
  quiz.open({
    number: n, questions: qs, glitchLast: first,
    startQi: part ? part.qi : 0, startGood: part ? part.good : 0,
    canStand: !first,
    onAnswer: (ok) => {
      audio.click();
      // правильный ответ тихий; ошибка громко пищит — её слышит Verity
      if (!ok) {
        if (verity.phase === 'evil') audio.alarm();
        verity.hear(player.pos, CFG.NOISE_COMPUTER);
        verity.addMistake();
      }
    },
    onDone: (good) => finishComputer(c, good, first),
  });
}

function finishComputer(c, good, first) {
  if (G.mode !== 'quiz') return; // уже поймали
  const pass = good >= CFG.PASS_NEED;
  c.state = pass ? 'pass' : 'fail';
  G.visited++; if (pass) G.passed++;
  ui.setComputers(G.visited, G.passed, CFG.COMPUTERS);
  if (G.passed >= CFG.COMPUTERS && !G.notebookGiven) giveNotebook();
  if (first) { transformation(c); return; }
  c.screen.draw(c.state);
  standUp();
  checkAllDone();
}

// встать из-за компьютера посреди теста (S): решённые вопросы сохраняются
function leaveComputer() {
  const c = G.quizPc;
  if (!c || !quiz.canLeave()) return;
  c.partial = { number: quiz.o.number, questions: quiz.o.questions, qi: quiz.qi, good: quiz.good };
  c.state = 'idle';
  audio.click();
  standUp();
}

function standUp() {
  G.quizPc = null;
  setDanger(0);
  quiz.close();
  player.seated = null;
  G.seatTarget = null;
  G.mode = 'play';
}

// Момент превращения после первого компьютера (сюжет, не наказание)
function transformation(c) {
  G.mode = 'event';
  $('quiz').classList.add('glitching');
  document.body.classList.add('glitch');
  audio.glitch(1.6);
  G.glitchScreen = c;
  after(1.5, () => {
    document.body.classList.remove('glitch');
    $('quiz').classList.remove('glitching');
    quiz.close();
    setLights(0.03);          // на секунду гаснет свет
    audio.distantSteps();     // вдали тяжёлые шаги
  });
  after(2.7, () => {
    // свет больше не включится — дальше игрок с фонариком
    G.dark = true;
    setLights(1);
    setFlash(true);
    audio.click();
    after(0.6, () => ui.hint('Свет погас. [F] Фонарик', 5));
    G.glitchScreen = null;
    c.screen.draw(c.state);
    verity.becomeEvil(player.pos); // игрок превращения не видит
    standUp();
    checkAllDone();
  });
}

function checkAllDone() {
  if (G.visited >= CFG.COMPUTERS && level.escapeDoor.locked) {
    level.escapeDoor.locked = false;
    arrows.visible = true;
    ui.hint('Все тесты пройдены. Найди выход ESCAPE', 6);
  }
}

// ---------- скример ----------
const headPos = new THREE.Vector3();
function startScream() {
  G.mode = 'scream';
  G.screamT = 0;
  quiz.close();
  player.seated = null;
  ui.setPrompt('');
  ui.hudVisible(false);
  verity.evil.position.set(verity.pos.x, 0, verity.pos.z);
  verity.evil.rotation.y = Math.atan2(player.pos.x - verity.pos.x, player.pos.z - verity.pos.z);
  verity.evil.scale.set(1, 1, 1);
  verity.evil.updateMatrixWorld(true);
  verity.headWorld(headPos);
  G.screamDir = { x: Math.sin(verity.evil.rotation.y), z: Math.cos(verity.evil.rotation.y) };
  audio.screamer();
}

function updateScream(dt) {
  G.screamT += dt;
  const t = G.screamT;
  // лицо дёргается вперёд
  const dist = t < 0.12 ? 0.8 : Math.max(0.36, 0.8 - (t - 0.12) * 3.2);
  const shake = (t < 0.12 ? 0.005 : 0.03) * (1 + t);
  camera.position.set(
    headPos.x + G.screamDir.x * dist + (Math.random() - 0.5) * shake,
    headPos.y + (Math.random() - 0.5) * shake,
    headPos.z + G.screamDir.z * dist + (Math.random() - 0.5) * shake,
  );
  camera.lookAt(headPos.x, headPos.y, headPos.z);
  plight.position.copy(camera.position);
  // помехи и крупные пиксели
  if (t > 0.25 && resOverride !== 90) { resOverride = 90; resize(); }
  $('noise').style.opacity = Math.min(0.55, t * 0.8);
  drawNoise();
  if (t > 1.5) $('black').style.opacity = 1;
  if (t > 2.0) die();
}

const noiseCtx = $('noise').getContext('2d');
const noiseImg = noiseCtx.createImageData(160, 90);
function drawNoise() {
  const d = noiseImg.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  noiseCtx.putImageData(noiseImg, 0, 0);
}

function die() {
  G.mode = 'dead';
  resOverride = null; resize();
  $('noise').style.opacity = 0;
  if (document.pointerLockElement) document.exitPointerLock();
  $('deathStats').innerHTML = `Время: ${fmtTime(G.time)}<br>Засчитано компьютеров: ${G.passed}/${CFG.COMPUTERS}`;
  ui.show('death');
}

// Конец партии: катсцена концовки, затем экран концовки.
// kind: 'secret' (тетрадь), иначе по числу засчитанных компьютеров.
function finishGame(kind) {
  if (!kind) kind = G.passed >= 7 ? 'good' : 'bad';
  if (sessionBest === null || G.time < sessionBest) sessionBest = G.time;
  try {
    const best = parseFloat(localStorage.getItem('verity_best'));
    if (!(best <= G.time)) localStorage.setItem('verity_best', String(G.time));
  } catch (e) { /* нет доступа */ }
  G.mode = 'cutscene';
  G.paused = false;  // катсцена идёт, даже если игра была на паузе
  ui.hideScreens();
  G.endKind = kind;
  G.canSkip = seenEndings().includes(kind);
  quiz.close();
  player.seated = null;
  ui.clearMessages();
  ui.hudVisible(false);
  document.body.classList.add('cut');
  $('skipHint').classList.toggle('hidden', !G.canSkip);
  if (document.pointerLockElement) document.exitPointerLock();
  if (G.dark) setFlash(true);
  cut.start(kind);
}

function showEnding(kind) {
  if (G.mode !== 'cutscene') return;
  cut.cleanup();
  audio.stopAll();
  document.body.classList.remove('cut');
  $('skipHint').classList.add('hidden');
  try {
    const seen = seenEndings();
    if (!seen.includes(kind)) { seen.push(kind); sessionStorage.setItem('verity_seen', JSON.stringify(seen)); }
  } catch (e) { /* нет доступа */ }
  G.mode = 'end';
  if (kind === 'good') audio.playMusic('goodMusic');
  else if (kind === 'bad') audio.playMusic('badMusic');
  else if (audio.wantMusic !== 'secretMusic') audio.playMusic('secretMusic');
  $('black').style.opacity = 0;
  $('ending').dataset.kind = kind;
  $('endTitle').textContent = ENDING_TITLES[kind];
  $('endStats').innerHTML = `Время: ${fmtTime(G.time)}<br>Засчитано компьютеров: ${G.passed}/${CFG.COMPUTERS}`
    + `<br>Лучшее время за сессию: ${fmtTime(sessionBest)}`;
  ui.show('ending');
}

function toMenu() {
  G.mode = 'menu';
  quiz.close();
  dialog.close();
  cut.cleanup();
  audio.stopMusic();
  audio.stopAll();
  document.body.classList.remove('cut');
  $('skipHint').classList.add('hidden');
  $('black').style.opacity = 0;
  ui.hudVisible(false);
  if (document.pointerLockElement) document.exitPointerLock();
  ui.show('menu');
}

// ---------- ввод ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (G.mode === 'cutscene') {
    if (e.code === 'Space' && G.canSkip) showEnding(G.endKind);
    return;
  }
  if (G.paused) return;
  if (G.mode === 'talk') { dialog.key(e.code); return; }
  if (G.mode === 'hide') { if (e.code === 'KeyE') leaveLocker(); return; }
  if ((G.mode === 'quiz' || G.mode === 'hamster') && quiz.active) {
    if (e.code === 'Digit1' || e.code === 'Numpad1') quiz.key(0);
    if (e.code === 'Digit2' || e.code === 'Numpad2') quiz.key(1);
    if (e.code === 'KeyS' && G.mode === 'quiz') leaveComputer();
    return;
  }
  if (G.mode !== 'play') return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyQ') useNotebook();
  if (e.code === 'KeyF' && G.dark) { setFlash(!G.flashOn); audio.click(); }
  if (e.code === 'Digit1') selectSlot(0);
  if (e.code === 'Digit2') selectSlot(1);
  if (e.code === 'Digit3') selectSlot(2);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('mousemove', (e) => {
  if (G.paused || (document.pointerLockElement !== canvas && !DEBUG)) return;
  if (G.mode === 'talk') dialog.moveCursor(e.movementX, e.movementY);
  else if ((G.mode === 'quiz' || G.mode === 'hamster') && quiz.active) quiz.moveCursor(e.movementX, e.movementY);
  else if (G.mode === 'play') player.look(e.movementX, e.movementY, settings.sens / 6);
});
document.addEventListener('mousedown', (e) => {
  if (G.paused || document.pointerLockElement !== canvas) return;
  if (e.button !== 0) return;
  if (G.mode === 'talk') dialog.click();
  else if ((G.mode === 'quiz' || G.mode === 'hamster') && quiz.active) quiz.click();
  else if (G.mode === 'play') useItem();
});
window.addEventListener('wheel', (e) => {
  if (G.mode !== 'play' || G.paused) return;
  selectSlot((G.slot + (e.deltaY > 0 ? 1 : 2)) % 3);
}, { passive: true });
function selectSlot(i) { G.slot = i; ui.selectSlot(i); }

// ---------- кнопки меню ----------
let settingsFrom = 'menu';
$('bPlay').addEventListener('click', () => { audio.unlock(); applySettings(); newGame(); });
$('bSettings').addEventListener('click', () => { settingsFrom = 'menu'; openSettings(); });
$('bPauseSettings').addEventListener('click', () => { settingsFrom = 'pause'; openSettings(); });
$('bBack').addEventListener('click', () => ui.show(settingsFrom));
$('bResume').addEventListener('click', () => lockPointer());
$('bToMenu').addEventListener('click', toMenu);
$('bRetry').addEventListener('click', newGame);
$('bDeathMenu').addEventListener('click', toMenu);
$('bAgain').addEventListener('click', newGame);
$('bEndMenu').addEventListener('click', toMenu);
function openSettings() {
  $('sVol').value = settings.volume; $('sSens').value = settings.sens;
  $('sBright').value = settings.bright; $('sQuality').value = settings.quality;
  ui.show('settings');
}
for (const [id, key, num] of [['sVol', 'volume', 1], ['sSens', 'sens', 1], ['sBright', 'bright', 1], ['sQuality', 'quality', 0]]) {
  $(id).addEventListener('input', (e) => {
    settings[key] = num ? Number(e.target.value) : e.target.value;
    saveSettings(); applySettings();
  });
}

// ---------- игровой цикл ----------
function update(dt) {
  ui.update(dt);
  if (G.mode === 'menu' || G.mode === 'dead' || G.mode === 'end') return;
  if (G.paused) return;
  if (G.mode === 'scream') { updateScream(dt); return; }
  if (G.mode === 'cutscene') {
    if (cut.update(dt) === 'done') { showEnding(G.endKind); return; }
    camera.getWorldDirection(fwd3);
    audio.setListener(camera.position.x, camera.position.y, camera.position.z, fwd3.x, fwd3.z);
    return;
  }

  G.time += dt;
  for (let i = G.timers.length - 1; i >= 0; i--) {
    const tm = G.timers[i];
    tm.t -= dt;
    if (tm.t <= 0) { G.timers.splice(i, 1); tm.fn(); }
  }

  // садимся за компьютер плавно
  if (G.seatTarget) {
    const k = Math.min(1, dt * 8);
    player.pos.x += (G.seatTarget.x - player.pos.x) * k;
    player.pos.z += (G.seatTarget.z - player.pos.z) * k;
  }
  player.update(dt, keys, G.mode === 'play');
  plight.position.set(player.pos.x, 2.4, player.pos.z);
  if (player.events.length) {
    for (const ev of player.events) if (ev === 'tired') ui.toast('Ты выдохся!', 2, true);
    player.events.length = 0;
  }
  // бег рядом с Verity — шум
  G.runNoiseT -= dt;
  if (player.running && G.runNoiseT <= 0) {
    G.runNoiseT = 0.5;
    verity.hear(player.pos, CFG.NOISE_RUN);
  }

  level.updateDoors(dt);
  level.updateRoomVisibility(player.pos.x, player.pos.z);
  quiz.update(dt);
  dialog.update(dt);
  if (G.glitchScreen) G.glitchScreen.screen.draw('glitch');
  for (const c of computers) if (c.state === 'idle' && c.room.group.visible) c.screen.draw('idle', G.time);

  // предметы, котики, NPC
  worldItems.update(G.time);
  for (const c of cats) {
    const r = c.update(dt, level, verity);
    if (r === 'hit') {
      verity.stunned = 5;
      audio.hiss({ x: verity.pos.x, y: 1.5, z: verity.pos.z });
      ui.toast('Есть пробитие!');
    }
  }
  cats = cats.filter(c => !c.done);
  const hev = hamster.update(dt, player, G.mode === 'play' && !player.seated);
  if (hev === 'notice') verity.hear(hamster.pos, CFG.NOISE_HAMSTER);
  if (hev === 'talk' && G.mode === 'play') startHamsterTalk();
  if (hamster.item && Math.hypot(hamster.pos.x - player.pos.x, hamster.pos.z - player.pos.z) < 1.0) {
    const slot = freeSlot();
    if (slot >= 0) {
      G.inv[slot] = hamster.item; hamster.item = null;
      hamster.state = 'sulk'; hamster.timer = 10; hamster.path = null;
      audio.pickup(); refreshInv();
      ui.toast('Предмет снова у тебя!');
    }
  }
  pushOut(hamster.pos, 0.35);

  // за компьютером: Verity близко — экран дёргается, слышно сердце
  if (G.mode === 'quiz' && verity.phase === 'evil') {
    const d = Math.hypot(verity.pos.x - player.pos.x, verity.pos.z - player.pos.z);
    const k = Math.max(0, Math.min(1, (CFG.DANGER_DIST - d) / (CFG.DANGER_DIST - 2)));
    setDanger(k);
    G.beatT -= dt;
    if (k > 0 && G.beatT <= 0) { G.beatT = 1.1 - k * 0.65; audio.heartbeat(0.35 + k * 0.65); }
  }
  verity.sight = !G.dark ? CFG.SIGHT_DIST : G.flashOn ? CFG.SIGHT_FLASH : CFG.SIGHT_DARK;
  if (G.mode !== 'event') {
    const res = verity.update(dt, player, G.time);
    if (res === 'caught') { if (G.locker) leaveLocker(true); startScream(); return; }
  }

  // интерфейс
  ui.setStamina(player.stamina, player.runLocked, player.boost);
  ui.setPrompt(G.mode === 'play' ? (promptFor(findInteract()) || itemPrompt()) : '');
  camera.getWorldDirection(fwd3);
  audio.setListener(camera.position.x, camera.position.y, camera.position.z, fwd3.x, fwd3.z);
}

// не даём игроку пройти сквозь NPC
function pushOut(p, r) {
  if (player.seated) return;
  const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz), R = r + CFG.PLAYER_R;
  if (d < R && d > 1e-4) { player.pos.x = p.x + dx / d * R; player.pos.z = p.z + dz / d * R; }
}

let last = performance.now();
let idleFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  if (G.mode === 'menu') {
    // меню: сцену не рисуем (экономим батарею)
    if (idleFrame++ % 30 === 0) renderer.clear();
    return;
  }
  if (cut.renderScene) { camera.updateMatrixWorld(); renderer.render(cut.renderScene, camera); }
  else renderer.render(scene, camera);
}

// ---------- старт ----------
applySettings();
ui.show('menu');
ui.hudVisible(false);
requestAnimationFrame(frame);

// Отладка: ?debug в адресе — доступ из консоли (window.VT)
if (DEBUG) {
  window.VT = { G, level, hamster, worldItems, refreshInv, useItem, cats: () => cats, nav, player, verity, quiz, computers: () => computers, camera, renderer, scene, newGame, startScream, interact, startComputer, cut, finishGame, showEnding, giveNotebook, setLights, setFlash,
    tp(x, z, yaw) { player.pos.set(x, 0, z); if (yaw !== undefined) player.yaw = yaw; } };
}
