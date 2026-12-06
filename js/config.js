// Общие числа игры. Меняй здесь, чтобы подстроить баланс.
export const CFG = {
  WALL_H: 3.2,          // высота стен, м
  DOOR_H: 2.3,          // высота дверного проёма
  PLAYER_R: 0.3,        // радиус игрока для столкновений
  EYE: 1.6,             // высота глаз
  SIT_EYE: 1.22,        // высота глаз сидя за компьютером

  WALK: 3.0,            // шаг, м/с
  RUN: 5.3,             // бег
  TIRED_WALK: 1.7,      // замедленный шаг после выдыхания

  STAM_DRAIN: 20,       // 100 / 5 сек бега
  STAM_REGEN_WALK: 10,  // 0→100 за 10 сек шагом
  STAM_REGEN_STAND: 100 / 6, // 0→100 за 6 сек стоя
  STAM_UNLOCK: 30,      // после нуля бег вернётся с 30%
  TIRED_TIME: 2.0,

  VERITY_SPEED_MIN: 3.4,  // чуть быстрее шага
  VERITY_SPEED_MAX: 5.0,  // чуть медленнее бега (RUN)
  SENSE_MAX: 8,           // «чутьё» в начале: раз в 8 сек
  SENSE_MIN: 3,           // в конце: раз в 3 сек
  MISTAKES_CAP: 10,       // после стольких ошибок Verity на максимуме
  SIGHT_DIST: 7,          // видит игрока напрямую на этом расстоянии
  CATCH_DIST: 1.05,
  DOOR_OPEN_TIME: 1.0,    // сколько Verity открывает дверь
  REPATH_MIN: 0.5,

  NOISE_DOOR: 18,         // радиусы, на которых Verity слышит шум
  NOISE_RUN: 14,
  NOISE_COMPUTER: 24,
  NOISE_HAMSTER: 16,      // писк Хомяка
  NOISE_MEME: 22,         // мемные звуки

  COMPUTERS: 10,
  QUESTIONS_PER_PC: 3,
  PASS_NEED: 2,
};

export const RES = {
  retro: 240,   // высота кадра в режиме «Ретро PS2»
  sharp: 540,   // режим «Чётче»
};
