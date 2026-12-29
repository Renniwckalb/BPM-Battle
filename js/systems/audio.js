// --- SONS DU JEU ---
// Fichiers créés avec jsfxr (npm run sounds, réglages dans tools/sounds/sounds.mjs) et joués par Web Audio.
// Ajouter un son = le définir dans sounds.mjs, l'ajouter à SOUNDS et à service-worker.js, puis appeler play("nom").

import { getEffectPower, onEffectsChange } from '../core/effectSettings.js';

const SOUNDS = ["tic", "boom", "charge", "move", "strike", "hurt", "death", "success", "whoosh"];
const FOLDER = "./assets/sounds/";
const HEADROOM = 0.72;      // Marge pour que plusieurs sons joués ensemble ne saturent pas
const CHARGE_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];   // Ré majeur pentatonique, en demi-tons (ré, mi, fa#, la, si...)
const MERGE_DELAY = 0.03;   // Même son demandé deux fois au même instant (les deux joueurs agissent) : joué une fois (s)

export default class AudioManager {
    /**
     * Charge les sons. Ils ne peuvent être joués qu'après un geste du joueur (voir init).
     */
    constructor() {
        this.ctx = null;
        this.output = null;     // Volume général, par lequel passent tous les sons
        this.buffers = {};      // Nom → son prêt à jouer
        this.lastPlayed = {};   // Nom → instant du dernier départ
        onEffectsChange(() => this.applyVolume());
        this.ready = this.load();
    }

    /**
     * Télécharge et décode tous les sons. Un son manquant reste muet, sans bloquer le jeu.
     */
    async load() {
        // Décodage possible sans attendre un geste du joueur, contrairement à la lecture
        const decoder = new OfflineAudioContext(1, 1, 44100);
        await Promise.all(SOUNDS.map(async name => {
            try {
                const response = await fetch(`${FOLDER}${name}.wav`);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                this.buffers[name] = await decoder.decodeAudioData(await response.arrayBuffer());
            } catch (e) {
                console.warn(`Son "${name}" indisponible.`, e);
            }
        }));
    }

    /**
     * Crée ou réactive le contexte audio Web après une interaction utilisateur
     */
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.output = this.ctx.createGain();
            this.output.connect(this.ctx.destination);
            this.applyVolume();
        }
        this.resume();
    }

    /**
     * Applique le volume choisi (au carré : l'oreille entend alors un réglage régulier)
     */
    applyVolume() {
        if (this.output) this.output.gain.value = HEADROOM * getEffectPower("sound") ** 2;
    }

    /**
     * Relance le contexte s'il est en pause (mobile : retour d'arrière-plan, appel téléphonique...)
     */
    resume() {
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* on retentera au prochain geste */ });
    }

    /**
     * Joue un son
     * @param {string} name : Nom du son (voir SOUNDS)
     * @param {number} [rate=1] : Vitesse de lecture (2 = une octave plus aigu)
     */
    play(name, rate = 1) {
        const buffer = this.buffers[name];
        if (!this.ctx || !buffer) return;
        this.resume();
        const now = this.ctx.currentTime;
        if (now - this.lastPlayed[name] < MERGE_DELAY) return;
        this.lastPlayed[name] = now;

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(this.output);
        source.start();
    }

    /**
     * Recharge : une note plus haut dans la gamme à chaque énergie (mêmes notes que les autres sons)
     * @param {number} energy : Énergie après la recharge
     */
    playCharge(energy) {
        const step = CHARGE_STEPS[Math.max(0, Math.min(energy, CHARGE_STEPS.length) - 1)];
        this.play("charge", Math.pow(2, step / 12));
    }
}
