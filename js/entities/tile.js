export default class Tile {
    /**
     * Crée une case de la grille
     * @param {number} col : Index de la colonne
     * @param {number} row : Index de la ligne
     * @param {boolean} [active=true] : Définit si la case est praticable
     * @param {string} [type="plot"] : Type visuel de la case (voir TileTypes)
     * @param {number} [height=1] : Niveau de la case (1 = sol, 2+ = surélevée)
     */
    constructor(col, row, active = true, type = "plot", height = 1) {
        this.col = col;
        this.row = row;
        this.active = active;     // Si false case bloquer
        this.type = type;
        this.height = height;
        this.occupant = null;     // Pointeur player
        this.isAttacked = false;  // Annimation d'attaque
        this.isReachable = false;  // Déplacement possible
        this.isTargetable = false; // Cible possible d'une attaque
        this.isAimed = false;      // Zone visée (survol)
        this.flashTimer = null;
    }
}
