export default class Tile {
    /**
     * Crée une case de la grille
     * @param {number} col : Index de la colonne
     * @param {number} row : Index de la ligne
     * @param {boolean} [active=true] : Définit si la case est praticable
     */
    constructor(col, row, active = true) {
        this.col = col;
        this.row = row;
        this.active = active;     // Si false case bloquer
        this.occupant = null;     // Pointeur player
        this.isAttacked = false;  // Annimation d'attaque
        this.isReachable = false;
        this.flashTimer = null;
    }
}