// Интерфейс: HUD, подсказки, всплывающие надписи, экраны меню.
const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.hud = $('hud');
    this.pcs = $('pcs');
    this.stamFill = $('stamFill');
    this.stamTimer = $('stamTimer');
    this.prompt = $('prompt');
    this.toastEl = $('toast');
    this.hintEl = $('hint');
    this.slots = [...document.querySelectorAll('#inv .slot')];
    this.toastT = 0; this.hintT = 0;
    this.lastPrompt = null;
    this.screens = ['menu', 'settings', 'pause', 'death', 'ending', 'resume'];
  }

  show(id) { for (const s of this.screens) $(s).classList.toggle('hidden', s !== id); }
  hideScreens() { for (const s of this.screens) $(s).classList.add('hidden'); }
  hudVisible(v) { this.hud.classList.toggle('hidden', !v); }

  setComputers(visited, passed, total) {
    this.pcs.innerHTML = `Компьютеры: ${visited}/${total}<small>засчитано: ${passed}</small>`;
  }

  setStamina(v, low, boostLeft) {
    this.stamFill.style.width = `${Math.max(0, Math.min(100, v))}%`;
    const cls = boostLeft > 0 ? 'boost' : (low ? 'low' : (v < 30 ? 'mid' : ''));
    if (this.stamFill.className !== cls) this.stamFill.className = cls;
    const t = boostLeft > 0 ? `${Math.ceil(boostLeft)}с` : '';
    if (this.stamTimer.textContent !== t) this.stamTimer.textContent = t;
  }

  // текст подсказки: '[E] Открыть дверь' → клавиша рисуется в рамке
  setPrompt(text) {
    if (text === this.lastPrompt) return;
    this.lastPrompt = text;
    if (!text) { this.prompt.innerHTML = ''; return; }
    this.prompt.innerHTML = text.replace(/\[([^\]]+)\]/g, '<span class="key">$1</span>');
  }

  toast(text, sec = 2, red = false) {
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('red', red);
    this.toastEl.style.opacity = 1;
    this.toastT = sec;
  }

  hint(text, sec = 5) {
    this.hintEl.innerHTML = text.replace(/\[([^\]]+)\]/g, '<span class="key">$1</span>');
    this.hintEl.style.opacity = 1;
    this.hintT = sec;
  }

  update(dt) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.style.opacity = 0; }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hintEl.style.opacity = 0; }
  }

  clearMessages() {
    this.toastT = 0; this.hintT = 0;
    this.toastEl.style.opacity = 0; this.hintEl.style.opacity = 0;
    this.setPrompt('');
  }

  selectSlot(i) { this.slots.forEach((s, k) => s.classList.toggle('sel', k === i)); }

  // inv: массив из 3 типов предметов или null; defs: описание предметов
  setInventory(inv, defs, notebookSrc) {
    this.slots.forEach((slot, k) => {
      const type = inv[k];
      if (slot.dataset.type === (type || '')) return;
      slot.dataset.type = type || '';
      slot.querySelectorAll('img, .lbl').forEach(e => e.remove());
      if (!type) return;
      const lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = { energy: 'Энергетик', cat: 'Котик', pen: 'Ручка', notebook: 'Тетрадь' }[type];
      const src = type === 'notebook' ? notebookSrc : defs[type].icon;
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.onerror = () => { img.remove(); slot.appendChild(lbl); };
        slot.appendChild(img);
      } else slot.appendChild(lbl);
    });
  }
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
