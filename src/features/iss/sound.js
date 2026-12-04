// Sons du casino générés avec Web Audio : aucun fichier à télécharger.
// Le contexte audio ne démarre qu'après un geste du joueur, et un bouton coupe tout.
const KEY = 'mission-namib:iss-son';

export function createSound(storage) {
  let context = null;
  let muted = false;
  try {
    muted = storage?.getItem(KEY) === 'off';
  } catch {
    muted = false;
  }

  function audio() {
    if (muted) return null;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    context ??= new Context();
    if (context.state === 'suspended') context.resume();
    return context;
  }

  // Une note brève : fréquence, durée, forme d'onde, volume, glissement de fréquence.
  function note(frequency, { at = 0, duration = 0.12, type = 'sine', volume = 0.12, slide = 0 } = {}) {
    const ctx = audio();
    if (!ctx) return;
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequency + slide), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  const play = {
    coin: () => { note(1320, { duration: 0.08, type: 'square', volume: 0.05 }); note(1760, { at: 0.07, duration: 0.14, type: 'square', volume: 0.05 }); },
    click: () => note(900, { duration: 0.03, type: 'triangle', volume: 0.06 }),
    card: () => note(300, { duration: 0.09, type: 'triangle', volume: 0.08, slide: 500 }),
    good: () => [523, 659, 784].forEach((f, i) => note(f, { at: i * 0.08, duration: 0.18, type: 'triangle', volume: 0.09 })),
    bad: () => note(220, { duration: 0.3, type: 'sawtooth', volume: 0.05, slide: -110 }),
    lever: () => note(160, { duration: 0.25, type: 'square', volume: 0.05, slide: 240 }),
    stop: () => note(440, { duration: 0.06, type: 'square', volume: 0.06 }),
    whoosh: () => note(200, { duration: 0.45, type: 'sine', volume: 0.07, slide: 600 }),
    grab: () => { note(120, { duration: 0.15, type: 'square', volume: 0.06 }); note(90, { at: 0.12, duration: 0.2, type: 'square', volume: 0.06 }); },
    jackpot: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => note(f, { at: i * 0.11, duration: 0.22, type: 'square', volume: 0.05 })),
  };

  return {
    play: (name) => {
      try {
        play[name]?.();
      } catch {
        // Le son est un bonus : une erreur audio ne doit jamais bloquer le jeu.
      }
    },
    // Cliquetis de roulette : un petit clic par case qui passe.
    tick: () => {
      try {
        note(1500 + Math.random() * 300, { duration: 0.02, type: 'square', volume: 0.025 });
      } catch {
        // idem
      }
    },
    muted: () => muted,
    toggle() {
      muted = !muted;
      try {
        storage?.setItem(KEY, muted ? 'off' : 'on');
      } catch {
        // Préférence non sauvegardée : elle vaut pour la session.
      }
      return muted;
    },
  };
}
