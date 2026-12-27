// --- GÉOMÉTRIE DE L'ÎLE ---
// Dimensions, voisinage des cases et profil du dessous rocheux (calcul pur, aucun dessin).

import { VIEW, seededRandom } from '../projection.js';

export const ISLAND = {
    BAND: 0.32,         // Hauteur de la bande de roche droite sous le sol (en largeur de case)
    DEPTH_MIN: 0.12,    // Profondeur de la pointe sous les bords gauche/droit (en largeur de case)
    DEPTH_MAX: 0.62,    // Profondeur de la pointe au centre de l'île
    INSET: 0.18,        // Retrait de la pointe sur les côtés de l'île
    SOIL: 0.45,         // Épaisseur de la bande de terre sous le liseré (en niveaux)
    HEADROOM: 0.75      // Place au-dessus des cases pour les personnages (en largeur de case)
};

/** Convertit une hauteur en largeurs de case vers des niveaux */
export const toLevels = cells => cells / VIEW.LEVEL_RATIO;

/**
 * Vrai si la case (c, r) existe et est active
 */
export function isActive(grid, c, r) {
    return r >= 0 && c >= 0 && r < grid.rows && c < grid.cols && grid.tiles[r][c].active;
}

/**
 * Vrai si la case est au bord avant de l'île (rien devant elle) : elle porte alors le dessous rocheux
 */
export function isFrontEdge(grid, tile) {
    return !isActive(grid, tile.col, tile.row + 1);
}

/**
 * Vrai si le dessous rocheux de la case s'arrête sur ce côté (aucun voisin au bord avant)
 * @param {number} dc : -1 (gauche) ou 1 (droite)
 */
export function hasOpenSide(grid, tile, dc) {
    const c = tile.col + dc;
    return !isActive(grid, c, tile.row) || !isFrontEdge(grid, grid.tiles[tile.row][c]);
}

/**
 * Calcule le profil du dessous de l'île (plus profond vers le centre) :
 * grid.underDepths[u] = profondeur à la frontière de colonne u, tile.depth = pointe sous la case.
 * @param {Grid} grid : Grille à préparer
 * @return {number} Profondeur maximale sous le sol (bande + pointe, en largeur de case)
 */
export function computeIslandDepths(grid) {
    const rand = seededRandom(grid.rows * 31 + grid.cols * 17 + 7);
    const span = ISLAND.DEPTH_MAX - ISLAND.DEPTH_MIN;
    grid.underDepths = Array.from({ length: grid.cols + 1 }, (_, u) =>
        ISLAND.DEPTH_MIN + span * Math.pow(Math.sin(Math.PI * u / grid.cols), 0.8) + rand() * 0.08);

    let max = 0;
    grid.tiles.forEach(row => row.forEach(tile => {
        const c = tile.col;
        tile.depth = (grid.underDepths[c] + grid.underDepths[c + 1]) / 2 + 0.04 + rand() * 0.1;
        tile.seed = Math.floor(rand() * 100000);
        if (tile.active) max = Math.max(max, tile.depth);
    }));
    return ISLAND.BAND + max;
}
