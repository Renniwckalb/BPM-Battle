// --- CASES EN SPRITES (rendus Blender, voir js/render/sprites.js) ---
// Appelé uniquement pour pré-dessiner les calques (voir index.js : getRowLayers).
// Une case = dessus + liseré + terre (tile_*), paroi rocheuse (wall_*) et, au bord avant, pointe (tip_*).

import { VIEW, projectPoint } from '../projection.js';
import { blitSprite } from '../sprites.js';
import { ISLAND, isActive, isFrontEdge, hasOpenSide } from './geometry.js';
import { drawNeighbourShadows } from './tileFaces.js';

/** Cadres des rendus de tools/sprites/render.py, en largeurs de case */
const TILE_OVERFLOW = 0.2;          // Marge vide au-dessus de la case
const TILE_FRONT = VIEW.LIP_RATIO + ISLAND.SOIL * VIEW.LEVEL_RATIO;
const WALL_HEIGHT = 0.8;
const VARIANTS = 3;
const TRIM = 2;                     // Bords unis : on peut les rogner sans décaler le motif
const OUTLINE = 0.022;              // Contour de l'île
const CORNER = 0.13;                // Arrondi des coins arrière
const INK = "#4E3442";

/**
 * Dessine la partie fixe d'une case
 * @param {CanvasRenderingContext2D} ctx : Contexte du calque
 * @param {Grid} grid : Grille (en coordonnées locales)
 * @param {Tile} tile : Case
 * @param {{x: Function, y: Function}} snap : Alignement sur les pixels du calque (pas de fente entre deux cases)
 */
export function drawTileSprite(ctx, grid, tile, snap) {
    const { col: c, row: r, height: h, seed } = tile;
    const cs = grid.cellSize;
    const x = snap.x(c * cs), w = snap.x((c + 1) * cs) - x;
    const top = projectPoint(grid, c, r, h).y;
    const soilEnd = snap.y(top + (VIEW.ROW_RATIO + TILE_FRONT) * cs);
    const edge = isFrontEdge(grid, tile);
    const rockEnd = snap.y(projectPoint(grid, c, r + 1, 0).y + (edge ? ISLAND.BAND * cs : 0));

    // Même hauteur pour toute l'île : les gouttes se raccordent d'une case à l'autre
    if (edge) {
        const left = hasOpenSide(grid, tile, -1), right = hasOpenSide(grid, tile, 1);
        const kind = left && right ? "single" : left ? "left" : right ? "right" : `mid${seed % 2}`;
        blitSprite(ctx, `tip_${kind}`, x, rockEnd, w, (grid.maxDepth - ISLAND.BAND) * cs, 0, 1, TRIM);
    }
    if (rockEnd > soilEnd) {
        // Paroi calée sur le bas de l'île : raccord continu même entre des cases de hauteurs différentes
        const wallEnd = projectPoint(grid, c, r + 1, 0).y + ISLAND.BAND * cs;
        const from = Math.max(0, 1 - (wallEnd - soilEnd) / cs / WALL_HEIGHT);
        const to = Math.max(from + 0.01, 1 - (wallEnd - rockEnd) / cs / WALL_HEIGHT);
        blitSprite(ctx, `wall_${(seed >> 2) % VARIANTS}`, x, soilEnd, w, rockEnd - soilEnd, from, to, TRIM);
    }
    // Le sprite commence juste sous son arête arrière. Derrière, si le sol est à la même hauteur,
    // il le chevauche d'un pixel : aucune fente entre les rangées, même en zoom.
    const behind = isActive(grid, c, r - 1) && grid.tiles[r - 1][c].height === h ? snap.pixel : 0;
    const faceTop = snap.y(top) - behind, faceHeight = snap.y(top + VIEW.ROW_RATIO * cs) - faceTop;
    const start = (TILE_OVERFLOW + 0.008) / (TILE_OVERFLOW + VIEW.ROW_RATIO + TILE_FRONT);
    blitSprite(ctx, `tile_${tile.type}_${(seed >> 4) % VARIANTS}`, x, faceTop, w, soilEnd - faceTop, start, 1, TRIM);

    // Damier discret, et cases surélevées plus claires (comme le dessin vectoriel)
    if ((c + r) % 2) { ctx.fillStyle = "rgba(40, 52, 30, 0.06)"; ctx.fillRect(x, faceTop, w, faceHeight); }
    if (h > 1) { ctx.fillStyle = `rgba(255, 255, 255, ${0.08 * (h - 1)})`; ctx.fillRect(x, faceTop, w, faceHeight); }
    drawNeighbourShadows(ctx, grid, tile);
    drawOutline(ctx, grid, tile, { x, w, top: faceTop, bottom: rockEnd });
}

/**
 * Contour cartoon, seulement là où l'île (ou un étage) s'arrête : rien entre deux cases de même hauteur
 */
function drawOutline(ctx, grid, tile, { x, w, top, bottom }) {
    const { col: c, row: r, height: h } = tile;
    const cs = grid.cellSize;
    const line = Math.max(1.5, cs * OUTLINE);
    const levelAt = (dc, dr) => isActive(grid, c + dc, r + dr) ? grid.tiles[r + dr][c + dc].height : 0;
    const back = levelAt(0, -1) < h;
    const near = top + line / 2;

    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.lineCap = "butt";
    let from = x, to = x + w;
    [-1, 1].forEach(dc => {
        const level = levelAt(dc, 0);
        if (level >= h) return;
        const corner = dc < 0 ? x : x + w;
        const side = corner - dc * line / 2;
        // Voisine plus basse : le trait s'arrête à son niveau
        const end = level ? top + (VIEW.ROW_RATIO + (h - level) * VIEW.LEVEL_RATIO) * cs : bottom;
        const radius = back && !level && !levelAt(0, -1) ? CORNER * cs : 0;
        if (radius) {
            // Coin arrière arrondi : on gomme l'angle puis on trace l'arc
            ctx.save();
            ctx.globalCompositeOperation = "destination-out";
            ctx.fillStyle = "#000";
            ctx.beginPath();
            ctx.moveTo(corner, top - 1);
            ctx.lineTo(corner + dc, top - 1);
            ctx.lineTo(corner + dc, top + radius);
            ctx.lineTo(corner, top + radius);
            ctx.arcTo(corner, top, corner - dc * radius, top, radius);
            ctx.lineTo(corner - dc * radius, top - 1);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(side, end);
        ctx.lineTo(side, back ? near + radius : top);
        if (radius) ctx.arcTo(side, near, side - dc * radius, near, radius - line / 2);
        if (radius) ctx.lineTo(corner - dc * radius, near);
        ctx.stroke();
        if (dc < 0) from = x + radius;
        else to = x + w - radius;
    });
    if (back) {
        ctx.fillStyle = INK;
        ctx.fillRect(from, top, to - from, line);
    }
}
