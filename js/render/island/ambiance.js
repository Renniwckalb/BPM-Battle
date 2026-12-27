// --- DÉCOR ANIMÉ DE L'ÎLE : halo, rochers flottants et drapeau du propriétaire ---

import { ThemeColors } from '../../core/config.js';
import { tileCorners, tracePolygon, seededRandom } from '../projection.js';
import { shade, withAlpha } from '../color.js';
import { IslandColors } from './colors.js';
import { spritesReady, getSprite } from '../sprites.js';
import { facePoint } from './tileDecor.js';

/** Drapeau en sprites (cadre de tools/sprites/render.py, en largeurs de case) */
const FLAG = { left: 0.05, top: 0.5, w: 0.36, h: 0.53, frames: 6, frameMs: 110 };

/** Densité de pixels actuelle du contexte (écran x zoom de la caméra) */
function pixelScale(ctx) {
    const m = ctx.getTransform();
    return Math.hypot(m.a, m.b) || 1;
}

/**
 * Halo coloré (couleur du propriétaire) derrière l'île et petits rochers flottants
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 */
export function drawAura(ctx, grid) {
    const b = grid.getBounds();
    const cx = (b.left + b.right) / 2;
    const cy = (b.groundTop + b.ground) / 2;
    const rx = (b.right - b.left) * 0.66;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    g.addColorStop(0, withAlpha(grid.color, 0.26));
    g.addColorStop(1, withAlpha(grid.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rochers flottants sous l'île
    const rand = seededRandom(grid.cols * 7 + grid.rows * 3);
    const t = Date.now() / 900;
    const cs = grid.cellSize;
    const scale = pixelScale(ctx);
    for (let i = 0; i < 3; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = cx + side * (b.right - b.left) * (0.42 + rand() * 0.12);
        const y = b.bottom - cs * (0.2 + rand() * 0.3) + Math.sin(t + i * 2.1) * cs * 0.05;
        const s = cs * (0.08 + rand() * 0.06);
        if (spritesReady()) {
            const w = s * 2.6;
            ctx.drawImage(getSprite(`pebble_${i % 2}`, w * scale), x - w / 2, y - w * 0.34, w, w);
            continue;
        }
        ctx.fillStyle = IslandColors.rockDark;
        tracePolygon(ctx, [{ x: x - s, y }, { x: x + s, y }, { x: x + s * 0.5, y: y + s * 0.9 }, { x: x - s * 0.2, y: y + s * 1.4 }]);
        ctx.fill();
        ctx.fillStyle = shade(ThemeColors.get('--tile-grass-top', '#A4C263'), -0.05);
        ctx.fillRect(x - s, y - s * 0.45, s * 2, s * 0.5);
    }
}

/**
 * Petit drapeau aux couleurs du propriétaire, planté sur la première case de l'île
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case porteuse
 */
export function drawFlag(ctx, grid, tile) {
    const cs = grid.cellSize;
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    const base = facePoint(q, 0.16, 0.3);
    if (spritesReady()) {
        const frame = Math.floor(Date.now() / FLAG.frameMs) % FLAG.frames;
        const sprite = getSprite(`flag_${frame}`, FLAG.w * cs * pixelScale(ctx), grid.color);
        ctx.drawImage(sprite, base.x - FLAG.left * cs, base.y - FLAG.top * cs, FLAG.w * cs, FLAG.h * cs);
        return;
    }
    const top = { x: base.x, y: base.y - cs * 0.42 };
    const wave = Math.sin(Date.now() / 300) * cs * 0.02;

    ctx.strokeStyle = ThemeColors.OUTLINE;
    ctx.lineWidth = Math.max(1.5, cs * 0.025);
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.quadraticCurveTo(top.x + cs * 0.12, top.y + wave, top.x + cs * 0.24, top.y + cs * 0.07 + wave);
    ctx.lineTo(top.x, top.y + cs * 0.14);
    ctx.closePath();
    ctx.fillStyle = grid.color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, cs * 0.015);
    ctx.stroke();
}
