// Все пути к файлам автора. Если файла нет — игра не ломается:
// звук заменяется синтезом (Web Audio API) или тишиной.
export const ASSETS = {
  audio: {
    verityIntro: 'audio/verity_intro.mp3',
    goodMinigun: 'audio/good_minigun.mp3',
    goodMusic: 'audio/good_music.mp3',
    badScream: 'audio/bad_scp_scream.mp3',
    badMusic: 'audio/bad_music.mp3',
    secretMusic: 'audio/secret_music.mp3',
    // Необязательные: если появятся — будут использованы вместо синтеза.
    goodHelicopter: 'audio/good_helicopter.mp3',
    goodExplosion: 'audio/good_explosion.mp3',
    badDoorBreak: 'audio/bad_door_break.mp3',
  },
  // Мемные звуки: meme_1.mp3, meme_2.mp3, ... перебираются до первого отсутствующего.
  memePattern: (n) => `audio/meme_${n}.mp3`,
  images: {
    verityPhase1: 'images/verity_phase1.jpg',
    verityPhase2: 'images/verity_phase2.jpg',
    juggernaut: 'images/juggernaut.jpg',
    scp096: 'images/scp096.jpg',
    deity: 'images/deity.jpg',
    hamster: 'images/hamster.jpg',
    memeguy: 'images/memeguy.jpg',
    itemEnergy: 'images/item_energy.jpg',
    itemCat: 'images/item_cat.jpg',
    itemPen: 'images/item_pen.jpg',
    itemNotebook1: 'images/item_notebook1.jpg',
    itemNotebook2: 'images/item_notebook2.jpg',
  },
};
