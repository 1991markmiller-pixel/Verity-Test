// Звук: файлы автора + синтез через Web Audio API.
// Если файла нет — играет синтезированная замена или тишина. Игра не ломается.
import { ASSETS } from '../assets.js';

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.volume = 0.8;
    this.loops = {};
  }

  // Вызывается после первого клика по «Играть»
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      // «искажение» для момента превращения
      this.shaper = this.ctx.createWaveShaper();
      this.shaper.curve = null;
      this.master.connect(this.shaper);
      this.shaper.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise(2);
      this.loadAll();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  async load(name, path) {
    try {
      const res = await fetch(path);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(arr);
      this.buffers[name] = buf;
      return buf;
    } catch (e) { return null; }
  }

  loadAll() {
    this.loading = {};
    // необязательные файлы (вертолёт, взрыв, дверь) подгружаются позже, в катсценах
    const optional = ['goodHelicopter', 'goodExplosion', 'badDoorBreak'];
    for (const [k, p] of Object.entries(ASSETS.audio)) if (!optional.includes(k)) this.loading[k] = this.load(k, p);
    this.loadMemes();
  }

  // meme_1.mp3, meme_2.mp3, ... — до первого отсутствующего
  async loadMemes() {
    this.memes = [];
    for (let n = 1; n < 50; n++) {
      const b = await this.load('meme' + n, ASSETS.memePattern(n));
      if (!b) break;
      this.memes.push('meme' + n);
    }
  }

  makeNoise(sec) {
    const n = Math.floor(this.ctx.sampleRate * sec);
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // ---------- слушатель и 3D-позиция ----------
  setListener(x, y, z, fx, fz) {
    if (!this.ctx) return;
    const L = this.ctx.listener, t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setValueAtTime(x, t); L.positionY.setValueAtTime(y, t); L.positionZ.setValueAtTime(z, t);
      L.forwardX.setValueAtTime(fx, t); L.forwardY.setValueAtTime(0, t); L.forwardZ.setValueAtTime(fz, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else {
      L.setPosition(x, y, z); L.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  // выход: либо сразу в master, либо через панораму в точке pos
  out(pos, ref = 2, roll = 1.1) {
    if (!pos) return this.master;
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 60;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1.5; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y ?? 1.5, pos.z);
    p.connect(this.master);
    return p;
  }

  // проиграть файл; если нет — вернуть false
  playFile(name, { pos = null, vol = 1, loop = false, ref = 3 } = {}) {
    if (!this.ctx || !this.buffers[name]) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    src.loop = loop;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(this.out(pos, ref));
    src.start();
    const h = { src, gain: g, name };
    this.active = this.active || new Set();
    this.active.add(h);
    src.onended = () => this.active.delete(h);
    return h;
  }

  // ---------- кирпичики синтеза ----------
  tone({ f = 440, f2 = null, type = 'sine', dur = 0.2, vol = 0.3, att = 0.005, pos = null, delay = 0, ref }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out(pos, ref));
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.2, vol = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, att = 0.005, pos = null, delay = 0, ref }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.out(pos, ref));
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // ---------- звуки игры ----------
  step(run) { // шаг игрока
    this.noise({ dur: 0.08, vol: run ? 0.18 : 0.1, f: 600 + Math.random() * 300, q: 0.8 });
    this.tone({ f: 90, f2: 50, dur: 0.07, vol: run ? 0.12 : 0.07 });
  }
  verityStep(pos) { // тяжёлый шаг Verity
    this.tone({ f: 70, f2: 35, dur: 0.22, vol: 0.55, pos, ref: 4 });
    this.noise({ dur: 0.12, vol: 0.25, f: 300, q: 1.2, pos, ref: 4 });
  }
  distantSteps() { // тяжёлые шаги вдали (момент превращения)
    for (let i = 0; i < 4; i++) {
      this.tone({ f: 55, f2: 30, dur: 0.35, vol: 0.35, delay: i * 0.55 });
      this.noise({ dur: 0.18, vol: 0.12, f: 200, delay: i * 0.55 });
    }
  }
  click() { this.tone({ f: 1400, type: 'square', dur: 0.03, vol: 0.08 }); }
  correct() {
    this.tone({ f: 660, type: 'square', dur: 0.12, vol: 0.12 });
    this.tone({ f: 990, type: 'square', dur: 0.18, vol: 0.12, delay: 0.1 });
  }
  wrong() {
    this.tone({ f: 150, type: 'sawtooth', dur: 0.4, vol: 0.2 });
    this.tone({ f: 155, type: 'square', dur: 0.4, vol: 0.12 });
  }
  pcDone(pass) {
    if (pass) [523, 659, 784].forEach((f, i) => this.tone({ f, type: 'square', dur: 0.15, vol: 0.1, delay: i * 0.1 }));
    else [300, 220].forEach((f, i) => this.tone({ f, type: 'sawtooth', dur: 0.25, vol: 0.14, delay: i * 0.18 }));
  }
  glitch(dur = 1.4) {
    if (!this.ctx) return;
    for (let t = 0; t < dur; t += 0.06 + Math.random() * 0.08) {
      if (Math.random() < 0.5) this.tone({ f: 80 + Math.random() * 2000, type: 'square', dur: 0.05 + Math.random() * 0.08, vol: 0.12, delay: t });
      else this.noise({ dur: 0.06, vol: 0.2, f: 200 + Math.random() * 4000, q: 4, delay: t });
    }
    this.distort(dur);
  }
  distort(dur) {
    if (!this.ctx) return;
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.round(x * 4) / 4; }
    this.shaper.curve = curve;
    setTimeout(() => { if (this.shaper) this.shaper.curve = null; }, dur * 1000);
  }
  doorCreak(pos, loud = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, dur = loud ? 1.0 : 0.6;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(loud ? 180 : 260, t);
    o.frequency.linearRampToValueAtTime(loud ? 120 : 340, t + dur);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 23;
    const lg = this.ctx.createGain(); lg.gain.value = 40;
    lfo.connect(lg); lg.connect(o.frequency);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud ? 0.5 : 0.12, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp); bp.connect(g); g.connect(this.out(pos, loud ? 5 : 2));
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    this.tone({ f: 120, f2: 60, dur: 0.12, vol: loud ? 0.4 : 0.15, pos, delay: dur - 0.05 });
  }
  breath() { // тяжёлое дыхание
    for (let i = 0; i < 3; i++) {
      this.noise({ dur: 0.45, vol: 0.14, f: 700, q: 0.7, att: 0.2, delay: i * 0.75 });
      this.noise({ dur: 0.3, vol: 0.08, f: 1300, q: 0.7, att: 0.1, delay: i * 0.75 + 0.42 });
    }
  }
  screamer() { // глухой удар + шипение помех, без крика
    this.tone({ f: 60, f2: 25, dur: 0.6, vol: 0.9 });
    this.noise({ dur: 1.3, vol: 0.5, type: 'highpass', f: 1500, q: 0.5, att: 0.02 });
    this.noise({ dur: 1.0, vol: 0.3, f: 400, q: 0.4 });
  }
  intro(pos) { // приветствие Verity (или синтез, если файла нет)
    if (!this.ctx) return;
    const go = () => {
      if (this.playFile('verityIntro', { pos, vol: 1, ref: 6 })) return;
      [523, 659, 784, 659, 1047].forEach((f, i) => this.tone({ f, type: 'triangle', dur: 0.18, vol: 0.2, delay: i * 0.16, pos, ref: 6 }));
    };
    const p = this.loading && this.loading.verityIntro;
    if (p && !this.buffers.verityIntro) p.then(go); else go();
  }

  // ---------- звуки Версии 2 ----------
  pickup() {
    this.tone({ f: 520, f2: 900, type: 'square', dur: 0.1, vol: 0.1 });
    this.tone({ f: 1040, type: 'square', dur: 0.08, vol: 0.08, delay: 0.08 });
  }
  gulp() {
    this.noise({ dur: 0.12, vol: 0.2, f: 1800, q: 2 }); // пшик банки
    for (let i = 0; i < 3; i++) this.tone({ f: 220, f2: 110, dur: 0.12, vol: 0.25, delay: 0.25 + i * 0.22 });
  }
  meow(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(500, t); o.frequency.linearRampToValueAtTime(820, t + 0.18); o.frequency.linearRampToValueAtTime(420, t + 0.55);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 5;
    bp.frequency.setValueAtTime(900, t); bp.frequency.linearRampToValueAtTime(1600, t + 0.2); bp.frequency.linearRampToValueAtTime(700, t + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(bp); bp.connect(g); g.connect(this.out(pos, 3));
    o.start(t); o.stop(t + 0.65);
  }
  hiss(pos) {
    this.noise({ dur: 0.9, vol: 0.5, type: 'highpass', f: 2500, q: 0.7, att: 0.03, pos, ref: 4 });
    this.tone({ f: 300, f2: 180, type: 'sawtooth', dur: 0.25, vol: 0.15, pos, ref: 4 });
  }
  squeak(pos) { // писк Хомяка «пи-пи!»
    for (let i = 0; i < 2; i++) this.tone({ f: 1900, f2: 2600, type: 'square', dur: 0.09, vol: 0.18, delay: i * 0.16, pos, ref: 3 });
  }
  sadSqueak(pos) {
    this.tone({ f: 1800, f2: 900, type: 'square', dur: 0.4, vol: 0.16, pos, ref: 3 });
  }
  seed() { // хрум семечки
    for (let i = 0; i < 3; i++) this.noise({ dur: 0.05, vol: 0.25, f: 3000, q: 1.5, delay: i * 0.09 });
  }
  meme(pos) { // случайный мемный звук; нет файлов — синтез
    if (this.memes && this.memes.length) {
      const k = this.memes[(Math.random() * this.memes.length) | 0];
      if (this.playFile(k, { pos, vol: 1, ref: 5 })) return;
    }
    const r = (Math.random() * 3) | 0;
    if (r === 0) [392, 370, 349, 311].forEach((f, i) => this.tone({ f, f2: f * 0.97, type: 'sawtooth', dur: i === 3 ? 0.9 : 0.3, vol: 0.18, delay: i * 0.32, pos, ref: 5 })); // грустный тромбон
    else if (r === 1) this.tone({ f: 120, f2: 900, type: 'sine', dur: 0.5, vol: 0.35, pos, ref: 5 });                                                    // «бо-ой-нг»
    else for (let i = 0; i < 3; i++) this.tone({ f: 466, type: 'sawtooth', dur: 0.22, vol: 0.25, delay: i * 0.26, pos, ref: 5 });                      // дудка
  }

  // гул ламп — тихий фон
  startHum() {
    if (!this.ctx || this.loops.hum) return;
    const g = this.ctx.createGain(); g.gain.value = 0.025;
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 100;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 50;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.master);
    o1.start(); o2.start();
    this.loops.hum = { g, stop: () => { o1.stop(); o2.stop(); } };
  }
  setHum(v) { if (this.loops.hum) this.loops.hum.g.gain.setTargetAtTime(0.025 * v, this.ctx.currentTime, 0.05); }
  stopFiles() {
    if (!this.active) return;
    for (const h of this.active) { try { h.src.stop(); } catch (e) { /* уже */ } }
    this.active.clear();
  }
  fadeOut(h, sec) {
    if (!h || !this.ctx) return;
    const t = this.ctx.currentTime;
    h.gain.gain.setValueAtTime(h.gain.gain.value, t);
    h.gain.gain.linearRampToValueAtTime(0.0001, t + sec);
    setTimeout(() => { try { h.src.stop(); } catch (e) { /* уже */ } }, sec * 1000 + 50);
  }
  // музыка концовок (своя, не останавливается вместе со звуками)
  playMusic(name) {
    this.stopMusic();
    if (!this.ctx) return;
    const go = () => {
      if (!this.buffers[name]) return;
      const src = this.ctx.createBufferSource(); src.buffer = this.buffers[name]; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0.8;
      src.connect(g); g.connect(this.master); src.start();
      this.music = { src, gain: g, name };
    };
    const p = this.loading && this.loading[name];
    if (!this.buffers[name] && p) p.then(() => { if (this.wantMusic === name) go(); });
    this.wantMusic = name;
    go();
  }
  stopMusic() {
    this.wantMusic = null;
    if (this.music) { try { this.music.src.stop(); } catch (e) { /* уже */ } this.music = null; }
  }
  // необязательный файл: загрузить по требованию
  ensure(name) {
    if (!this.ctx || this.buffers[name] || (this.loading && this.loading[name])) return;
    this.loading[name] = this.load(name, ASSETS.audio[name]);
  }

  // ---------- звуки катсцен ----------
  thud(vol = 0.7, pos = null) {
    this.tone({ f: 90, f2: 35, dur: 0.35, vol, pos });
    this.noise({ dur: 0.15, vol: vol * 0.5, f: 400, q: 0.8, pos });
  }
  whoosh() { this.noise({ dur: 0.5, vol: 0.3, f: 300, f2: 2500, q: 1.5, att: 0.15 }); }
  spinUp() {
    this.tone({ f: 60, f2: 900, type: 'sawtooth', dur: 2.6, vol: 0.16, att: 0.4 });
    this.noise({ dur: 2.6, vol: 0.12, f: 400, f2: 3000, q: 3, att: 0.5 });
  }
  minigun(sec) { // если файла нет — синтез очереди
    const h = this.playFile('goodMinigun', { vol: 1 });
    if (h) return h;
    for (let t = 0; t < sec; t += 0.045) this.noise({ dur: 0.04, vol: 0.35, f: 1200, q: 0.6, delay: t });
    return null;
  }
  helicopter() {
    this.ensure('goodHelicopter');
    const h = this.playFile('goodHelicopter', { vol: 1, loop: true });
    if (h) return h;
    // синтез: шум, «рубленый» с частотой лопастей
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const g = this.ctx.createGain(); g.gain.value = 0;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 11; lfo.type = 'square';
    const lg = this.ctx.createGain(); lg.gain.value = 0.25;
    const master = this.ctx.createGain(); master.gain.value = 0.8;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(master); master.connect(this.master);
    src.start(); lfo.start();
    const handle = { src, gain: master, name: 'heli' };
    this.active = this.active || new Set(); this.active.add(handle);
    handle.stopAll = () => { try { src.stop(); lfo.stop(); } catch (e) { /* уже */ } };
    src.onended = () => { try { lfo.stop(); } catch (e) { /* уже */ } };
    return handle;
  }
  explosion() {
    this.ensure('goodExplosion');
    if (this.playFile('goodExplosion', { vol: 1 })) return;
    this.tone({ f: 70, f2: 20, dur: 2.5, vol: 0.9, att: 0.01 });
    this.noise({ dur: 2.8, vol: 0.7, type: 'lowpass', f: 1800, f2: 120, q: 0.5, att: 0.01 });
    this.noise({ dur: 0.4, vol: 0.5, type: 'highpass', f: 2000, q: 0.5 });
  }
  doorBreak() {
    this.ensure('badDoorBreak');
    if (this.playFile('badDoorBreak', { vol: 1 })) return;
    this.thud(0.9);
    this.noise({ dur: 0.7, vol: 0.5, f: 900, q: 0.5, att: 0.005 });
    for (let i = 0; i < 6; i++) this.noise({ dur: 0.06, vol: 0.3, f: 1500 + Math.random() * 2000, q: 2, delay: 0.1 + Math.random() * 0.5 });
  }
  sobs(pos, count = 4) {
    for (let i = 0; i < count; i++) {
      const d = i * 1.1 + Math.random() * 0.3;
      this.noise({ dur: 0.35, vol: 0.18, f: 900, q: 3, att: 0.08, delay: d, pos });
      this.tone({ f: 420, f2: 300, type: 'triangle', dur: 0.3, vol: 0.06, delay: d + 0.05, pos });
      this.noise({ dur: 0.2, vol: 0.12, f: 1400, q: 4, att: 0.05, delay: d + 0.45, pos });
    }
  }
  scratch(dur = 0.6) { // скрип пера
    for (let t = 0; t < dur; t += 0.05) this.noise({ dur: 0.06, vol: 0.12, type: 'highpass', f: 3500 + Math.random() * 2000, q: 2, delay: t });
  }
  rumble() {
    this.tone({ f: 40, f2: 30, dur: 2.5, vol: 0.6, att: 0.4 });
    this.noise({ dur: 2.5, vol: 0.3, type: 'lowpass', f: 200, q: 0.5, att: 0.5 });
    for (let i = 0; i < 5; i++) this.noise({ dur: 0.08, vol: 0.25, f: 2500, q: 3, delay: 0.4 + i * 0.35 });
  }
  dissolve() {
    for (let i = 0; i < 16; i++) this.tone({ f: 600 + i * 90 + Math.random() * 60, type: 'sine', dur: 0.5, vol: 0.06, delay: i * 0.25 });
    this.noise({ dur: 4, vol: 0.12, type: 'highpass', f: 4000, q: 0.5, att: 1 });
  }
  lampPop(pos) {
    this.noise({ dur: 0.08, vol: 0.5, type: 'highpass', f: 2500, q: 0.5, pos });
    for (let i = 0; i < 5; i++) this.tone({ f: 3000 + Math.random() * 3000, type: 'sine', dur: 0.08, vol: 0.06, delay: 0.05 + i * 0.05, pos });
  }
  shyScream(vol = 1) { // крик Скромника; нет файла — синтез
    const h = this.playFile('badScream', { vol });
    if (h) return h;
    this.tone({ f: 700, f2: 1100, type: 'sawtooth', dur: 2.5, vol: 0.3 * vol, att: 0.1 });
    this.noise({ dur: 2.5, vol: 0.3 * vol, f: 1500, q: 2, att: 0.1 });
    return null;
  }

  stopAll() {
    this.stopFiles();
    for (const k of Object.keys(this.loops)) { try { this.loops[k].stop(); } catch (e) { /* уже остановлен */ } delete this.loops[k]; }
  }
}
