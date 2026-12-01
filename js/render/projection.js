// --- PROJECTION "VUE DE FACE 3/4" (style Sprout Lands) ---
// Les cases sont des rectangles vus du dessus, légèrement inclinés : on voit la face supérieure
// et la face avant de chaque case (les colonnes vont vers la droite, les lignes vers le bas).
// Une grille est repérée par :
//  - grid.x, grid.y : position écran du coin haut-gauche de la case (0, 0), au niveau 0
//  - grid.cellSize  : largeur d'une case (en pixels CSS)
// Les coordonnées (u, v) sont des coins de cases : u suit les colonnes, v les lignes.
// Chaque niveau monte la case de LEVEL_RATIO * cellSize.

export const VIEW = {
    ROW_RATIO: 0.6,      // Hauteur à l'écran de la face supérieure / largeur
    LEVEL_RATIO: 0.18,   // Hauteur d'un niveau / largeur
    LIP_RATIO: 0.05      // Épaisseur du liseré d'herbe sur la face avant / largeur
};

/**
 * Projette un coin de case à l'écran
 * @param {{x: number, y: number, cellSize: number}} grid : Grille de référence
 * @param {number} u : Coordonnée de colonne (peut être fractionnaire)
 * @param {number} v : Coordonnée de ligne (peut être fractionnaire)
 * @param {number} [level=0] : Niveau (hauteur, peut être négatif sous le sol)
 * @return {{x: number, y: number}} Point écran
 */
export function projectPoint(grid, u, v, level = 0) {
    const w = grid.cellSize;
    return {
        x: grid.x + u * w,
        y: grid.y + v * w * VIEW.ROW_RATIO - level * w * VIEW.LEVEL_RATIO
    };
}

/**
 * Coins de la face supérieure d'une case
 * (back = haut-gauche, right = haut-droit, front = bas-droit, left = bas-gauche)
 * @param {Object} grid : Grille de référence
 * @param {number} c : Colonne
 * @param {number} r : Ligne
 * @param {number} level : Niveau de la face
 * @return {{back: Object, right: Object, front: Object, left: Object}} Coins (points écran)
 */
export function tileCorners(grid, c, r, level) {
    return {
        back:  projectPoint(grid, c, r, level),
        right: projectPoint(grid, c + 1, r, level),
        front: projectPoint(grid, c + 1, r + 1, level),
        left:  projectPoint(grid, c, r + 1, level)
    };
}

/**
 * Trace un polygone fermé dans le contexte (sans le remplir)
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Array<{x: number, y: number}>} points : Sommets
 */
export function tracePolygon(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
}

/**
 * Générateur pseudo-aléatoire déterministe (même graine = même suite)
 * @param {number} seed : Graine
 * @return {Function} Fonction renvoyant un nombre dans [0, 1[
 */
export function seededRandom(seed) {
    let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
