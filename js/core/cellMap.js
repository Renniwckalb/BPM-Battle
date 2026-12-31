// --- ENSEMBLE DE CASES EN MÉMOIRE BRUTE ---
// Équivalent d'un tableau C : un seul bloc de mémoire (ArrayBuffer), et chaque case repérée par un entier
// (son « pointeur » : ligne * colonnes + colonne) au lieu d'un texte "col,ligne". Aucun objet créé par case.

const ABSENT = -1;

export default class CellMap {
    /**
     * @param {number} cols : Colonnes de la grille
     * @param {number} rows : Lignes de la grille
     */
    constructor(cols, rows) {
        const count = cols * rows;
        const memory = new ArrayBuffer(count * 8);
        this.cols = cols;
        this.rows = rows;
        this.cost = new Int32Array(memory, 0, count).fill(ABSENT);   // Coût du déplacement (ABSENT = hors de l'ensemble)
        this.damage = new Float32Array(memory, count * 4, count);    // Cœurs perdus
    }

    /** Ajoute (ou remplace) une case */
    set(col, row, cost, damage) {
        const ptr = row * this.cols + col;
        this.cost[ptr] = cost;
        this.damage[ptr] = damage;
    }

    /** Vrai si la case fait partie de l'ensemble (coordonnées quelconques : elles peuvent venir du réseau) */
    has(col, row) {
        return col >= 0 && row >= 0 && col < this.cols && row < this.rows && this.cost[row * this.cols + col] !== ABSENT;
    }

    /** Coût d'une case (Infinity si elle est absente) */
    getCost(col, row) { return this.has(col, row) ? this.cost[row * this.cols + col] : Infinity; }

    /** Cœurs perdus sur une case (0 si elle est absente) */
    getDamage(col, row) { return this.has(col, row) ? this.damage[row * this.cols + col] : 0; }

    /**
     * Liste les cases de l'ensemble
     * @return {Array<{col: number, row: number, damage: number}>} Cases, ligne par ligne
     */
    toArray() {
        const cells = [];
        for (let ptr = 0; ptr < this.cost.length; ptr++) {
            if (this.cost[ptr] !== ABSENT) cells.push({ col: ptr % this.cols, row: Math.floor(ptr / this.cols), damage: this.damage[ptr] });
        }
        return cells;
    }
}
