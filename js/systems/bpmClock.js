// --- HORLOGE DU MODE BPM ---
// Compte des mesures de 3 temps (tic, tic, boom) et prévient le moteur à chaque temps.

const BEATS_PER_BAR = 3;

export default class BpmClock {
    /**
     * @param {Object} handlers
     * @param {Function} handlers.onTic : Appelé aux deux premiers temps
     * @param {Function} handlers.onBoom : Appelé au 3e temps
     */
    constructor({ onTic, onBoom }) {
        this.onTic = onTic;
        this.onBoom = onBoom;
        this.beat = 0;          // Temps courant (0 = boom, 1 et 2 = tic)
        this.rafId = null;
        this.lastTime = 0;
        this.tempo = 0;
    }

    /**
     * Démarre (ou redémarre) l'horloge au début d'une mesure
     * @param {Object} p
     * @param {number} p.tempo : Durée d'un temps en millisecondes
     */
    start({ tempo }) {
        this.stop();
        this.tempo = tempo;
        this.beat = 0;
        this.lastTime = performance.now();
        this.schedule();
    }

    /**
     * Arrête l'horloge
     */
    stop() {
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.rafId = null;
    }

    /**
     * Programme la vérification à la prochaine image
     */
    schedule() {
        this.rafId = requestAnimationFrame((time) => this.update(time));
    }

    /**
     * Joue les temps écoulés depuis la dernière image. Après un onglet inactif, les mesures manquées sont
     * sautées : les rejouer toutes d'un coup enchaînerait autant de tours sans que le joueur puisse agir.
     * @param {number} now : Temps fourni par requestAnimationFrame
     */
    update(now) {
        const id = this.rafId;
        if (!id) return;

        // On saute des mesures entières pour garder le rythme : au plus un "boom" est joué
        const missedBeats = Math.floor((now - this.lastTime) / this.tempo);
        const bars = Math.floor(Math.max(0, missedBeats - 1) / BEATS_PER_BAR);
        this.lastTime += bars * BEATS_PER_BAR * this.tempo;

        // (rafId change si l'horloge est arrêtée ou relancée pendant un temps)
        while (this.rafId === id && now - this.lastTime >= this.tempo) {
            this.lastTime += this.tempo;
            this.playBeat();
        }
        if (this.rafId === id) this.schedule();
    }

    /**
     * Joue un temps de la mesure
     */
    playBeat() {
        this.beat = (this.beat + 1) % BEATS_PER_BAR;
        if (this.beat === 0) this.onBoom();
        else this.onTic();
    }
}
