// Тесты по английскому: банк слов и экран компьютера.
// Каждое слово: [английское, русское, похожее англ., похожее рус.]
export const WORDS = [
  // компьютеры 1–3: самые простые
  [
    ['cat', 'кошка', 'dog', 'собака'], ['dog', 'собака', 'wolf', 'волк'],
    ['red', 'красный', 'blue', 'синий'], ['sun', 'солнце', 'moon', 'луна'],
    ['apple', 'яблоко', 'pear', 'груша'], ['one', 'один', 'two', 'два'],
    ['two', 'два', 'three', 'три'], ['milk', 'молоко', 'water', 'вода'],
    ['house', 'дом', 'room', 'комната'], ['book', 'книга', 'notebook', 'тетрадь'],
    ['big', 'большой', 'small', 'маленький'], ['bird', 'птица', 'fish', 'рыба'],
    ['mother', 'мама', 'father', 'папа'], ['green', 'зелёный', 'yellow', 'жёлтый'],
    ['hand', 'рука', 'leg', 'нога'], ['eye', 'глаз', 'ear', 'ухо'],
    ['bed', 'кровать', 'table', 'стол'], ['tree', 'дерево', 'flower', 'цветок'],
    ['cup', 'чашка', 'plate', 'тарелка'], ['car', 'машина', 'bus', 'автобус'],
    ['egg', 'яйцо', 'meat', 'мясо'], ['boy', 'мальчик', 'girl', 'девочка'],
    ['nose', 'нос', 'mouth', 'рот'],
  ],
  // компьютеры 4–7: средние
  [
    ['school', 'школа', 'shop', 'магазин'], ['window', 'окно', 'door', 'дверь'],
    ['teacher', 'учитель', 'doctor', 'врач'], ['happy', 'счастливый', 'sad', 'грустный'],
    ['Monday', 'понедельник', 'Tuesday', 'вторник'], ['kitchen', 'кухня', 'bathroom', 'ванная'],
    ['friend', 'друг', 'brother', 'брат'], ['garden', 'сад', 'park', 'парк'],
    ['morning', 'утро', 'evening', 'вечер'], ['winter', 'зима', 'summer', 'лето'],
    ['chair', 'стул', 'sofa', 'диван'], ['river', 'река', 'lake', 'озеро'],
    ['street', 'улица', 'road', 'дорога'], ['hungry', 'голодный', 'tired', 'уставший'],
    ['cheese', 'сыр', 'butter', 'масло'], ['sister', 'сестра', 'aunt', 'тётя'],
    ['holiday', 'каникулы', 'weekend', 'выходные'], ['clock', 'часы', 'calendar', 'календарь'],
    ['angry', 'злой', 'scared', 'испуганный'], ['city', 'город', 'village', 'деревня'],
    ['breakfast', 'завтрак', 'dinner', 'ужин'], ['homework', 'домашнее задание', 'lesson', 'урок'],
    ['Friday', 'пятница', 'Sunday', 'воскресенье'],
  ],
  // компьютеры 8–10: сложные
  [
    ['beautiful', 'красивый', 'ugly', 'некрасивый'], ['always', 'всегда', 'never', 'никогда'],
    ['yesterday', 'вчера', 'tomorrow', 'завтра'], ['weather', 'погода', 'season', 'время года'],
    ['to forget', 'забывать', 'to remember', 'помнить'], ['sometimes', 'иногда', 'often', 'часто'],
    ['dangerous', 'опасный', 'careful', 'осторожный'], ['quiet', 'тихий', 'loud', 'громкий'],
    ['difficult', 'трудный', 'easy', 'лёгкий'], ['to understand', 'понимать', 'to explain', 'объяснять'],
    ['enough', 'достаточно', 'almost', 'почти'], ['neighbour', 'сосед', 'stranger', 'незнакомец'],
    ['already', 'уже', 'still', 'всё ещё'], ['to borrow', 'брать взаймы', 'to lend', 'давать взаймы'],
    ['expensive', 'дорогой', 'cheap', 'дешёвый'], ['to choose', 'выбирать', 'to change', 'менять'],
    ['journey', 'путешествие', 'meeting', 'встреча'], ['to whisper', 'шептать', 'to shout', 'кричать'],
    ['knowledge', 'знание', 'memory', 'память'], ['to believe', 'верить', 'to doubt', 'сомневаться'],
    ['suddenly', 'внезапно', 'slowly', 'медленно'], ['to hide', 'прятаться', 'to escape', 'сбегать'],
  ],
];

export function tierForComputer(n) { // n — порядковый номер компьютера, 1..10
  return n <= 3 ? 0 : n <= 7 ? 1 : 2;
}

const GLITCH_MARKS = ['̷', '̸', '̴', '̶', '̵', '҉', '͒', '̿', '͆'];
const JUNK = '▓▒░█#@%&$¤§¶Ξ¿?!*';
export function zalgo(s, k = 1) {
  let o = '';
  for (const ch of s) {
    o += ch;
    for (let i = 0; i < k; i++) if (Math.random() < 0.7) o += GLITCH_MARKS[(Math.random() * GLITCH_MARKS.length) | 0];
  }
  return o;
}
function junk(n) { let o = ''; for (let i = 0; i < n; i++) o += JUNK[(Math.random() * JUNK.length) | 0]; return o; }

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Quiz {
  constructor(audio) {
    this.audio = audio;
    this.el = document.getElementById('quiz');
    this.head = this.el.querySelector('.q-head');
    this.prompt = this.el.querySelector('.q-prompt');
    this.word = this.el.querySelector('.q-word');
    this.opts = [...this.el.querySelectorAll('.opt')];
    this.fb = this.el.querySelector('.q-fb');
    this.cursor = document.getElementById('qcursor');
    this.opts.forEach((b, i) => b.addEventListener('click', () => this.answer(i)));
    this.active = false;
    this.resetBank();
  }

  resetBank() {
    this.pool = WORDS.map(t => shuffle(t.slice()));
  }

  makeQuestions(tier, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      // если слова уровня кончились — берём из соседнего
      let t = tier;
      while (!this.pool[t].length) t = (t + 1) % 3;
      const [en, ru, wen, wru] = this.pool[t].pop();
      const toRu = Math.random() < 0.5;
      const options = toRu ? [ru, wru] : [en, wen];
      const order = Math.random() < 0.5 ? [0, 1] : [1, 0];
      out.push({
        prompt: toRu ? 'Как переводится на русский?' : 'Как сказать по-английски?',
        word: toRu ? en : ru,
        options: order.map(k => options[k]),
        correct: order.indexOf(0),
      });
    }
    return out;
  }

  // opts: { number, questions, glitchLast, onAnswer(correct), onDone(correctCount) }
  open(opts) {
    this.o = opts;
    this.qi = opts.startQi || 0; this.good = opts.startGood || 0;
    this.active = true; this.locked = false; this.finished = false;
    this.el.classList.remove('hidden', 'glitching', 'q-pass', 'q-fail', 'hamster');
    this.el.classList.toggle('canstand', !!opts.canStand);
    if (opts.cls) this.el.classList.add(opts.cls);
    this.cx = window.innerWidth / 2; this.cy = window.innerHeight * 0.62;
    this.cursor.classList.remove('hidden');
    this.moveCursor(0, 0);
    this.show();
  }

  close() {
    this.active = false;
    this.el.classList.add('hidden');
    this.cursor.classList.add('hidden');
  }

  isGlitchQ() { return this.o.glitchLast && this.qi === this.o.questions.length - 1; }

  show() {
    const q = this.o.questions[this.qi];
    this.head.textContent = this.o.head || `КОМПЬЮТЕР №${this.o.number} · ВОПРОС ${this.qi + 1}/${this.o.questions.length}`;
    this.fb.textContent = '';
    this.opts.forEach(b => b.classList.remove('right', 'wrong', 'hover'));
    if (this.isGlitchQ()) {
      this.el.classList.add('broken');
      this.glitchT = 0;
      this.renderGlitch();
    } else {
      this.el.classList.remove('broken');
      this.prompt.textContent = q.prompt;
      this.word.textContent = q.word;
      this.opts.forEach((b, i) => { b.querySelector('.t').textContent = q.options[i]; b.style.transform = ''; });
    }
    this.locked = false;
  }

  renderGlitch() {
    this.prompt.textContent = zalgo('What is ', 2) + '▓▒░…';
    this.word.textContent = zalgo(junk(6), 2);
    this.opts.forEach(b => {
      b.querySelector('.t').textContent = junk(4 + ((Math.random() * 5) | 0));
      b.style.transform = `translate(${(Math.random() - 0.5) * 14}px, ${(Math.random() - 0.5) * 8}px)`;
    });
  }

  update(dt) {
    if (!this.active) return;
    if (this.isGlitchQ() && !this.locked) {
      this.glitchT += dt;
      if (this.glitchT > 0.09) { this.glitchT = 0; this.renderGlitch(); }
    }
  }

  // можно ли встать: не во время ответа и не на итоговом экране
  canLeave() { return this.active && this.o.canStand && !this.locked && !this.finished; }

  key(k) { if (this.active && (k === 0 || k === 1)) this.answer(k); }

  moveCursor(dx, dy) {
    this.cx = Math.max(0, Math.min(window.innerWidth - 2, this.cx + dx));
    this.cy = Math.max(0, Math.min(window.innerHeight - 2, this.cy + dy));
    this.cursor.style.left = `${this.cx}px`; this.cursor.style.top = `${this.cy}px`;
    const el = document.elementFromPoint(this.cx, this.cy);
    const opt = el && el.closest ? el.closest('.opt') : null;
    this.opts.forEach(b => b.classList.toggle('hover', b === opt));
  }

  click() {
    if (!this.active) return;
    const el = document.elementFromPoint(this.cx, this.cy);
    const opt = el && el.closest ? el.closest('.opt') : null;
    if (opt) this.answer(this.opts.indexOf(opt));
  }

  answer(i) {
    if (!this.active || this.locked) return;
    this.locked = true;
    const q = this.o.questions[this.qi];
    const glitch = this.isGlitchQ();
    const ok = !glitch && i === q.correct;
    if (ok) { this.good++; this.audio.correct(); this.opts[i].classList.add('right'); this.fb.textContent = 'Верно!'; }
    else {
      this.audio.wrong();
      this.opts[i].classList.add('wrong');
      if (!glitch) this.opts[q.correct].classList.add('right');
      this.fb.textContent = glitch ? zalgo('ОШИБКА', 2) : 'Неверно';
    }
    this.o.onAnswer(ok);
    setTimeout(() => {
      if (!this.active) return;
      this.qi++;
      if (this.qi < this.o.questions.length) { this.show(); return; }
      this.finished = true;
      if (this.o.glitchLast || this.o.noSummary) { this.o.onDone(this.good); return; }
      const pass = this.good >= 2;
      this.el.classList.add(pass ? 'q-pass' : 'q-fail');
      this.prompt.textContent = pass ? 'ТЕСТ ЗАСЧИТАН' : 'ТЕСТ НЕ ЗАСЧИТАН';
      this.word.textContent = `${this.good} из ${this.o.questions.length}`;
      this.fb.textContent = '';
      this.opts.forEach(b => { b.querySelector('.t').textContent = ''; });
      this.audio.pcDone(pass);
      setTimeout(() => { if (this.active) this.o.onDone(this.good); }, 1300);
    }, glitch ? 600 : 850);
  }
}
