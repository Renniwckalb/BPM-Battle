export default class AudioManager {
    /**
     * Initialise le gestionnaire audio sans contexte actif
     */
    constructor() {
        this.ctx = null;
    }

    /**
     * Crée ou réactive le contexte audio Web après une interaction utilisateur
     */
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        this.resume();
    }

    /**
     * Relance le contexte s'il est en pause (mobile : retour d'arrière-plan, appel téléphonique...)
     */
    resume() {
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* on retentera au prochain geste */ });
    }
    
    /**
     * Génère et joue un son synthétique
     * @param {number} frequency : Fréquence en Hertz
     * @param {string} type : Type d'onde ("sine", "square", "triangle", "sawtooth")
     * @param {number} duration : Durée en secondes
     * @param {number} vol : Volume initial (entre 0 et 1)
     */
    playTone(frequency, type, duration, vol) {
        if (!this.ctx) return;
        this.resume();

        const oscillator = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, this.ctx.currentTime);
        gainNode.gain.setValueAtTime(vol, this.ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        oscillator.connect(gainNode);
        gainNode.connect(this.ctx.destination);

        oscillator.start();
        oscillator.stop(this.ctx.currentTime + duration);
    }

    /**
     * Joue le son court de préparation du rythme (Tic)
     */
    playTic() {
        this.playTone(800, 'sine', 0.1, 0.5);
    }

    /**
     * Joue le son du 3e temps, celui où les actions sont validées (Boom)
     */
    playBoom() {
        this.playTone(200, 'square', 0.3, 0.7);
    }
}