// --- DÉFINITION DES SONS DU JEU ---
// Après une modification : npm run sounds (recrée assets/sounds/*.wav).
//
// Gamme : ré majeur pentatonique (D E F# A B). Tous les sons à hauteur nette restent dans cette gamme :
// ils partent souvent ensemble, et n'importe quel mélange de ces cinq notes sonne juste.
//
// Un son est fait d'une ou plusieurs couches, chacune étant soit :
//  - des paramètres jsfxr (https://sfxr.me pour essayer, bouton « serialize ») ;
//  - un fichier de tools/sounds/sources/ ({ file: "..." }) :
//      tic.wav, toc.wav : blocs de bois accordés, créés avec sfxbrew (tic : F#5 ; toc : D4 + D5 + A5)
//      punch.wav        : impact « punch » réaliste, Moose Tracker (surtout des graves)
//      swing.wav        : « whoosh », Moose Tracker (seed 2)

const RATE = 44100;
const SQUARE = 0, SAWTOOTH = 1, SINE = 2, NOISE = 3;

/** Fréquence de départ, en Hertz */
const hz = f => Math.sqrt(f / 3528 - 0.001);

/** Fréquence d'une note, ex : "F#5" */
const note = name => {
    const [, letter, octave] = name.match(/^([A-G]#?)(\d)$/);
    const step = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].indexOf(letter);
    return hz(440 * 2 ** ((step - 9) / 12 + Number(octave) - 4));
};

/** Durée d'une phase (attaque, maintien, chute), en secondes */
const sec = s => Math.sqrt(s * RATE / 100000);

/** Glissement de fréquence : multiplie la fréquence par `ratio` au bout de `s` secondes */
const slide = (ratio, s) => Math.cbrt(Math.log(ratio) / (0.01 * s * RATE));

/** Saut de note : `semitones` demi-tons plus haut (ou plus bas si négatif) après `s` secondes */
const jump = (semitones, s) => {
    const period = 2 ** (-semitones / 12);
    return {
        p_arp_mod: period < 1 ? Math.sqrt((1 - period) / 0.9) : -Math.sqrt((period - 1) / 10),
        p_arp_speed: 1 - Math.sqrt((s * RATE - 32) / 20000)
    };
};

/** Une note de la chute du coup fatal */
const fallNote = (name, at, decay, gain = 1) => ({
    gain, at, wave_type: SQUARE, p_duty: 0.35, p_base_freq: note(name),
    p_env_sustain: sec(0.05), p_env_punch: 0.3, p_env_decay: sec(decay), p_lpf_freq: 0.75
});

/** Volume perçu commun à tous les sons, en dB (plus proche de 0 = plus fort) */
export const LEVEL = -16;

/**
 * Un son par événement : { ...paramètres jsfxr } ou { layers: [{ gain, at, ...couche }] }
 *  - level (facultatif) : volume propre au son, seulement s'il doit rester en retrait, ex : LEVEL - 4
 *  - gain : part de la couche dans le mélange ; at : départ en secondes
 *  - drive (facultatif, > 1) : saturation, qui rend le son plus dense et agressif
 */
export const SOUNDS = {
    // Temps faible du métronome : « tic » d'horloge en bois. Discret, car il tourne en boucle
    tic: { level: LEVEL - 6, drive: 2.5, layers: [{ file: "tic.wav" }] },

    // Temps fort, celui où les actions partent : « toc » plus grave
    boom: { drive: 3, layers: [{ file: "toc.wav" }] },

    // Recharge : pièce ramassée, une note puis son octave. Le jeu monte d'une note de la gamme à chaque énergie
    charge: {
        wave_type: SQUARE, p_duty: 0.35,
        p_base_freq: note("D4"), ...jump(12, 0.06),
        p_env_sustain: sec(0.07), p_env_punch: 0.35, p_env_decay: sec(0.2), p_lpf_freq: 0.8
    },

    // Déplacement : petit saut feutré, glissé d'un ré au ré suivant. Très discret, car il revient à presque chaque tour
    move: {
        level: LEVEL - 13, wave_type: SINE,
        p_base_freq: note("D4"), p_freq_ramp: slide(2, 0.11),
        p_env_attack: sec(0.008), p_env_sustain: sec(0.03), p_env_decay: sec(0.07)
    },

    // Attaque réussie : coup de jeu de combat. Claquement et craquement (téléphone), poids du poing (casque, enceintes)
    strike: {
        drive: 1.8, layers: [
            { gain: 0.6, file: "punch.wav" },
            { gain: 1.2, wave_type: NOISE, p_base_freq: hz(1100), p_env_sustain: sec(0.01), p_env_decay: sec(0.045), p_hpf_freq: 0.2 },
            { gain: 0.45, wave_type: SQUARE, p_base_freq: hz(240), p_freq_ramp: slide(0.35, 0.1), p_env_sustain: sec(0.02), p_env_decay: sec(0.07), p_lpf_freq: 0.6 },
            { gain: 1, at: 0.008, wave_type: NOISE, p_base_freq: hz(300), p_freq_ramp: slide(0.3, 0.2), p_env_sustain: sec(0.04), p_env_decay: sec(0.17), p_lpf_freq: 0.75 }
        ]
    },

    // Attaque dans le vide : souffle qui monte puis s'éteint, sans impact
    whoosh: { drive: 2.5, layers: [{ file: "swing.wav" }] },

    // Joueur touché : « aïe », deux notes qui tombent (fa# puis si)
    hurt: {
        wave_type: SAWTOOTH,
        p_base_freq: note("F#5"), ...jump(-7, 0.045),
        p_env_sustain: sec(0.06), p_env_punch: 0.4, p_env_decay: sec(0.14), p_lpf_freq: 0.8, p_hpf_freq: 0.1
    },

    // Coup fatal : chute note à note, qui finit sur un si grave (couleur triste de la gamme)
    death: {
        layers: [
            fallNote("D5", 0, 0.1), fallNote("B4", 0.11, 0.1), fallNote("F#4", 0.22, 0.12), fallNote("B3", 0.34, 0.38, 1.1)
        ]
    },

    // Étape de tutoriel réussie : ré puis la, montants
    success: {
        wave_type: SQUARE, p_duty: 0.3,
        p_base_freq: note("D5"), ...jump(7, 0.11),
        p_env_sustain: sec(0.18), p_env_punch: 0.2, p_env_decay: sec(0.28), p_lpf_freq: 0.8
    }
};
