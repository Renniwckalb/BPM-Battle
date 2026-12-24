// --- ÉTATS ANIMÉS D'UNE CASE ---
// Attaque, visée, déplacement possible, sélection : redessinés à chaque image.

import { ThemeColors } from '../../core/config.js';
import { tileCorners, tracePolygon } from '../projection.js';
import { withAlpha } from '../color.js';
import { facePoint } from './tileDecor.js';

/**
 * Remplit la face supérieure d'une case (surbrillances), légèrement en retrait
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {string} color : Couleur de remplissage
 * @param {number} [inset=0.1] : Retrait (0..0.5)
 */
function fillTop(ctx, grid, tile, color, inset = 0.1) {
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    tracePolygon(ctx, [facePoint(q, inset, inset), facePoint(q, 1 - inset, inset), facePoint(q, 1 - inset, 1 - inset), facePoint(q, inset, 1 - inset)]);
    ctx.fillStyle = color;
    ctx.fill();
}

/**
 * Dessine les états dynamiques d'une case (attaque, déplacement possible, sélection)
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 */
export function drawTileState(ctx, grid, tile) {
    const c = tile.col, r = tile.row;
    if (tile.isAttacked) {
        fillTop(ctx, grid, tile, ThemeColors.ATTACKED, 0.04);
    } else if (tile.isTargetable) {
        const pulse = 0.5 + Math.sin(Date.now() / 220) * 0.5;
        if (tile.isAimed) {
            ctx.globalAlpha = 0.55 + pulse * 0.25;
            fillTop(ctx, grid, tile, ThemeColors.ATTACKED, 0.06);
            ctx.globalAlpha = 1;
        }
        drawReticle(ctx, grid, tile, tile.isAimed ? 1 : 0.45 + pulse * 0.4);
    } else if (tile.isReachable) {
        ctx.globalAlpha = 0.65 + Math.sin(Date.now() / 260) * 0.2;
        fillTop(ctx, grid, tile, ThemeColors.REACHABLE, 0.12);
        ctx.globalAlpha = 1;
        const p = grid.getCellCenter(c, r, tile.height);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, grid.cellSize * 0.07, grid.cellSize * 0.04, 0, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(ThemeColors.OUTLINE, 0.5);
        ctx.fill();
    } else if (grid.selectedCol === c && (grid.selectedRow === -1 || grid.selectedRow === r)) {
        fillTop(ctx, grid, tile, ThemeColors.SELECTED, 0.06);
    }
}

/**
 * Réticule de visée : quatre coins sur la face supérieure d'une case attaquable
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {number} alpha : Opacité (pulsation)
 */
function drawReticle(ctx, grid, tile, alpha) {
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    const i = 0.14, len = 0.22;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ThemeColors.DANGER;
    ctx.lineWidth = Math.max(2, grid.cellSize * 0.03);
    ctx.lineCap = "round";
    ctx.beginPath();
    [[i, i, 1, 1], [1 - i, i, -1, 1], [1 - i, 1 - i, -1, -1], [i, 1 - i, 1, -1]].forEach(([s, t, ds, dt]) => {
        const a = facePoint(q, s + ds * len, t), o = facePoint(q, s, t), b = facePoint(q, s, t + dt * len);
        ctx.moveTo(a.x, a.y); ctx.lineTo(o.x, o.y); ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.restore();
}
