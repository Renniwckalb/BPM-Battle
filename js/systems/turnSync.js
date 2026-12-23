// --- SYNCHRONISATION DES TOURS EN LIGNE ---
// Garantit que les deux joueurs résolvent exactement les mêmes actions, dans le même ordre :
//  - une action validée ou reçue est définitive (la première fait foi, les doublons sont ignorés) ;
//  - un tour n'est livré qu'une fois, quand les deux actions sont connues.
// Ne dépend ni du réseau ni de l'affichage : le moteur envoie et transmet les messages.

export default class TurnSync {
    constructor() {
        this.reset("p1");
    }

    /**
     * Repart du tour 0
     * @param {string} role : Rôle du joueur local ("p1" ou "p2")
     */
    reset(role) {
        this.role = role;
        this.tick = 0;          // Numéro du tour courant
        this.takenTick = -1;    // Dernier tour livré par takeReady
        this.local = new Map();
        this.remote = new Map();
    }

    /** Vrai si l'action locale du tour courant est déjà validée */
    get hasCommitted() { return this.local.has(this.tick); }

    /**
     * Valide l'action locale du tour courant
     * @param {Object} action : Action du joueur local
     * @return {boolean} Faux si une action était déjà validée pour ce tour
     */
    commit(action) {
        if (this.hasCommitted) return false;
        this.local.set(this.tick, action);
        return true;
    }

    /**
     * Enregistre l'action de l'adversaire (tours passés et doublons ignorés)
     * @param {number} tick : Numéro du tour concerné
     * @param {Object} action : Action de l'adversaire
     */
    receive(tick, action) {
        if (tick < this.tick || this.remote.has(tick)) return;
        this.remote.set(tick, action);
    }

    /**
     * Livre les deux actions du tour courant dès qu'elles sont connues, une seule fois par tour
     * @return {{p1: Object, p2: Object}|null} Actions des joueurs, ou null si le tour n'est pas prêt
     */
    takeReady() {
        const { tick, local, remote } = this;
        if (tick === this.takenTick || !local.has(tick) || !remote.has(tick)) return null;
        this.takenTick = tick;
        const mine = local.get(tick), theirs = remote.get(tick);
        return this.role === "p1" ? { p1: mine, p2: theirs } : { p1: theirs, p2: mine };
    }

    /**
     * Passe au tour suivant
     */
    next() {
        this.local.delete(this.tick);
        this.remote.delete(this.tick);
        this.tick++;
    }
}
