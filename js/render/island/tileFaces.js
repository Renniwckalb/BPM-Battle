// --- FACES D'UNE CASE (partie fixe) ---
// Face avant (herbe, terre, roche), dessous de l'île et face supérieure avec son décor.
// Appelé uniquement pour pré-dessiner les calques (voir index.js : getRowLayers).

import { getTileType } from '../../data/tileTypes.js';
import { VIEW, projectPoint, tileCorners, tracePolygon, seededRandom } from '../projection.js';
import { shade, withAlpha } from '../color.js';
import { IslandColors } from './colors.js';
import { ISLAND, toLevels, isActive, isFrontEdge, hasOpenSide } from './geometry.js';
import { TileDecors } from './tileDecor.js';

const LIP = VIEW.LIP_RATIO / VIEW.LEVEL_RATIO;   // Liseré d'herbe, en niveaux

/**
 * Remplit une bande horizontale de la face avant d'une case entre deux niveaux
 */
function frontBand(ctx, grid, tile, top, bottom, color) {
    const a = projectPoint(grid, tile.col, tile.row + 1, top);
    const b = projectPoint(grid, tile.col + 1, tile.row + 1, bottom);
    ctx.fillStyle = color;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
}

/**
 * Dessine la face avant d'une case (liseré d'herbe, terre, roche) et, au bord avant, le dessous de l'île
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {Object} colors : Couleurs du type de case
 */
export function drawFront(ctx, grid, tile, colors) {
    const { col: c, row: r, height: h } = tile;
    const cs = grid.cellSize;
    const lipBottom = h - LIP;
    const soilBottom = Math.max(0, lipBottom - ISLAND.SOIL);

    frontBand(ctx, grid, tile, lipBottom, soilBottom, IslandColors.soil);
    frontBand(ctx, grid, tile, soilBottom, 0, IslandColors.rock);

    // Liseré sombre sous la terre + strates entre les niveaux
    const line = Math.max(1, cs * 0.014);
    const sd = projectPoint(grid, c, r + 1, soilBottom);
    ctx.fillStyle = IslandColors.soilDark;
    ctx.fillRect(sd.x, sd.y - line, cs, line * 1.5);
    ctx.fillStyle = withAlpha(IslandColors.rockDark, 0.5);
    for (let lvl = Math.floor(soilBottom); lvl >= 1; lvl--) {
        const p = projectPoint(grid, c, r + 1, lvl);
        ctx.fillRect(p.x, p.y, cs, line);
    }

    // Liseré d'herbe avec de petites gouttes qui débordent sur la terre
    frontBand(ctx, grid, tile, h, lipBottom, colors.lip);
    const rand = seededRandom(tile.seed + 3);
    const lip = projectPoint(grid, c, r + 1, lipBottom);
    ctx.fillStyle = colors.lip;
    for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(lip.x + cs * (0.15 + rand() * 0.7), lip.y, cs * (0.025 + rand() * 0.015), 0, Math.PI);
        ctx.fill();
    }

    if (isFrontEdge(grid, tile)) drawUnderside(ctx, grid, tile);

    // Séparation verticale entre colonnes
    const top = projectPoint(grid, c, r + 1, h);
    const bottom = projectPoint(grid, c, r + 1, isFrontEdge(grid, tile) ? -toLevels(ISLAND.BAND) : 0);
    ctx.fillStyle = IslandColors.line;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(top.x - line / 2, top.y, line, bottom.y - top.y);
    ctx.fillRect(top.x + cs - line / 2, top.y, line, bottom.y - top.y);
    ctx.globalAlpha = 1;
}

/**
 * Dessine le dessous rocheux sous une case du bord avant : bande droite puis pointe déchiquetée
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case du bord avant
 */
function drawUnderside(ctx, grid, tile) {
    const { col: c, row: r } = tile;
    const openL = hasOpenSide(grid, tile, -1), openR = hasOpenSide(grid, tile, 1);
    const band = -toLevels(ISLAND.BAND);
    frontBand(ctx, grid, tile, 0, band, IslandColors.rock);

    // Les côtés de l'île (pas de voisin au bord avant) rentrent vers l'intérieur
    const insL = openL ? ISLAND.INSET : 0;
    const insR = openR ? ISLAND.INSET : 0;
    const dL = openL ? ISLAND.DEPTH_MIN : grid.underDepths[c];
    const dR = openR ? ISLAND.DEPTH_MIN : grid.underDepths[c + 1];

    const v = r + 1;
    tracePolygon(ctx, [
        projectPoint(grid, c, v, band),
        projectPoint(grid, c + 1, v, band),
        projectPoint(grid, c + 1 - insR, v, band - toLevels(dR)),
        projectPoint(grid, c + 0.5, v, band - toLevels(tile.depth)),
        projectPoint(grid, c + insL, v, band - toLevels(dL))
    ]);
    ctx.fillStyle = IslandColors.rockDark;
    ctx.fill();

    // Arête entre la bande et la pointe
    const a = projectPoint(grid, c, v, band);
    ctx.fillStyle = withAlpha(IslandColors.line, 0.5);
    ctx.fillRect(a.x, a.y, grid.cellSize, Math.max(1, grid.cellSize * 0.012));
}

/**
 * Ombres portées sur le dessus d'une case par ses voisines plus hautes
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 */
export function drawNeighbourShadows(ctx, grid, tile) {
    const { col: c, row: r, height: h } = tile;
    const q = tileCorners(grid, c, r, h);
    const cs = grid.cellSize;
    const w = q.right.x - q.back.x, ht = q.left.y - q.back.y;
    ctx.fillStyle = "rgba(40, 52, 30, 0.22)";
    const higher = (dc, dr) => isActive(grid, c + dc, r + dr) && grid.tiles[r + dr][c + dc].height > h;
    if (higher(-1, 0)) ctx.fillRect(q.back.x, q.back.y, cs * 0.14, ht);
    if (higher(1, 0)) ctx.fillRect(q.right.x - cs * 0.14, q.back.y, cs * 0.14, ht);
    if (higher(0, -1)) ctx.fillRect(q.back.x, q.back.y, w, ht * 0.12);
}

/**
 * Dessine la face supérieure d'une case et son décor
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {Object} colors : Couleurs du type de case
 */
export function drawTop(ctx, grid, tile, colors) {
    const { col: c, row: r, height: h } = tile;
    const q = tileCorners(grid, c, r, h);
    const cs = grid.cellSize;
    const w = q.right.x - q.back.x, ht = q.left.y - q.back.y;

    // Les cases surélevées sont plus claires (comme dans Sprout Lands)
    const base = shade(colors.top, 0.09 * (h - 1));
    ctx.fillStyle = (c + r) % 2 === 0 ? base : shade(base, -0.035);
    ctx.fillRect(q.back.x, q.back.y, w, ht);

    drawNeighbourShadows(ctx, grid, tile);

    // Reflet sur l'arête arrière
    ctx.fillStyle = colors.light;
    ctx.fillRect(q.back.x, q.back.y, w, Math.max(1, cs * 0.02));

    const decor = TileDecors[getTileType(tile.type).decor];
    if (decor) {
        ctx.save();
        decor(ctx, q, cs, seededRandom(tile.seed || (c * 13 + r * 7 + 1)), colors);
        ctx.restore();
    }

    ctx.strokeStyle = IslandColors.line;
    ctx.lineWidth = Math.max(1, cs * 0.012);
    ctx.globalAlpha = 0.35;
    ctx.strokeRect(q.back.x, q.back.y, w, ht);
    ctx.globalAlpha = 1;
}
