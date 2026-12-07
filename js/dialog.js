// Разговор с доброй Verity в начале игры. Один раз за партию.
// Реплики короткие: Verity сразу обозначает свою границу.
export const VERITY_TALK = [
  { verity: '', player: 'Чем ты мне можешь помочь?' },
  { verity: 'Улыбкой. Пока она есть.', player: 'Ладно.' },
];

export class Dialog {
  constructor(audio) {
    this.audio = audio;
    this.el = document.getElementById('dialog');
    this.text = this.el.querySelector('.d-text');
    this.opt = this.el.querySelector('.d-opt');
    this.optText = this.opt.querySelector('.t');
    this.cursor = document.getElementById('qcursor');
    this.opt.addEventListener('click', () => this.choose());
    this.active = false;
  }

  // onDone вызывается, когда диалог закончился
  open(lines, onDone) {
    this.lines = lines; this.i = 0; this.onDone = onDone;
    this.active = true;
    this.el.classList.remove('hidden');
    this.cx = window.innerWidth / 2; this.cy = window.innerHeight * 0.75;
    this.cursor.classList.remove('hidden');
    this.moveCursor(0, 0);
    this.show();
  }

  show() {
    const l = this.lines[this.i];
    this.full = l.verity; this.shown = 0; this.typeT = 0;
    this.text.textContent = '';
    this.text.classList.toggle('empty', !l.verity);
    this.optText.textContent = l.player;
    this.opt.style.visibility = l.verity ? 'hidden' : 'visible'; // ответ — после того как Verity договорит
  }

  close() {
    this.active = false;
    this.el.classList.add('hidden');
    this.cursor.classList.add('hidden');
  }

  // реплика Verity печатается по буквам
  update(dt) {
    if (!this.active || this.shown >= this.full.length) return;
    this.typeT += dt;
    while (this.typeT > 0.05 && this.shown < this.full.length) {
      this.typeT -= 0.05;
      this.shown++;
      if (this.full[this.shown - 1] !== ' ') this.audio.click();
    }
    this.text.textContent = this.full.slice(0, this.shown);
    if (this.shown >= this.full.length) this.opt.style.visibility = 'visible';
  }

  choose() {
    if (!this.active || this.opt.style.visibility === 'hidden') return;
    this.i++;
    if (this.i < this.lines.length) { this.show(); return; }
    this.close();
    this.onDone();
  }

  key(code) { if (code === 'Digit1' || code === 'Numpad1' || code === 'KeyE') this.choose(); }

  moveCursor(dx, dy) {
    this.cx = Math.max(0, Math.min(window.innerWidth - 2, this.cx + dx));
    this.cy = Math.max(0, Math.min(window.innerHeight - 2, this.cy + dy));
    this.cursor.style.left = `${this.cx}px`; this.cursor.style.top = `${this.cy}px`;
    const el = document.elementFromPoint(this.cx, this.cy);
    this.opt.classList.toggle('hover', !!(el && el.closest && el.closest('.d-opt')));
  }

  click() {
    const el = document.elementFromPoint(this.cx, this.cy);
    if (el && el.closest && el.closest('.d-opt')) this.choose();
  }
}
