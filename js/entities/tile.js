/** États d'une case : un bit chacun, dans l'octet de la case (grid.states) */
export const TILE_STATE = { ATTACKED: 1, REACHABLE: 2, TARGETABLE: 4, AIMED: 8, THREATENED: 16 };

export default class Tile {
    /**
     * Crée une case de la grille
     * @param {number} col : Index de la colonne
     * @param {number} row : Index de la ligne
     * @param {boolean} [active=true] : Définit si la case est praticable
     * @param {string} [type="plot"] : Type visuel de la case (voir TileTypes)
     * @param {number} [height=1] : Niveau de la case (1 = sol, 2+ = surélevée)
     * @param {Grid} grid : Grille, qui garde les états de toutes ses cases dans un seul bloc de mémoire
     */
    constructor(col, row, active = true, type = "plot", height = 1, grid) {
        this.ptr = row * grid.cols + col;   // Position de la case dans la mémoire de la grille
        this.states = grid.states;
        this.damages = grid.damages;
        this.col = col;
        this.row = row;
        this.active = active;     // Si false case bloquer
        this.type = type;
        this.height = height;
        this.occupant = null;     // Pointeur player
        this.flashTimer = null;
    }

    /** Animation d'attaque */
    get isAttacked() { return (this.states[this.ptr] & TILE_STATE.ATTACKED) !== 0; }
    /** Déplacement possible */
    get isReachable() { return (this.states[this.ptr] & TILE_STATE.REACHABLE) !== 0; }
    /** Cible possible d'une attaque */
    get isTargetable() { return (this.states[this.ptr] & TILE_STATE.TARGETABLE) !== 0; }
    /** Zone visée (survol) */
    get isAimed() { return (this.states[this.ptr] & TILE_STATE.AIMED) !== 0; }
    /** Frappée au prochain tour (attaque sur plusieurs tours) */
    get isThreatened() { return (this.states[this.ptr] & TILE_STATE.THREATENED) !== 0; }
    /** Cœurs perdus : en se déplaçant ici (chute), ou sous l'attaque visée */
    get damage() { return this.damages[this.ptr]; }
}
