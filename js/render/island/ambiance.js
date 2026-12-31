// --- DÉCOR ANIMÉ DE L'ÎLE : halo et rochers flottants ---

import { ThemeColors } from '../../core/config.js';
import { tracePolygon, seededRandom } from '../projection.js';
import { shade, withAlpha } from '../color.js';
import { IslandColors } from './colors.js';
import { spritesReady, getSprite } from '../sprites.js';

/** Densité de pixels actuelle du contexte (écran x zoom de la caméra) */
function pixelScale(ctx) {
    const m = ctx.getTransform();
    return Math.hypot(m.a, m.b) || 1;
}

const HALO_RATIO = 0.62;   // Hauteur / largeur du halo
const HALO_SIZE = 256;     // Largeur de l'image : c'est un dégradé doux, l'agrandir ne se voit pas
const halos = new Map();

/**
 * Halo pré-dessiné une fois par couleur : recalculer ce dégradé à chaque image était l'un des dessins les plus lents
 * @param {string} color : Couleur du propriétaire de l'île
 * @return {HTMLCanvasElement} Image du halo
 */
function getHalo(color) {
    let canvas = halos.get(color);
    if (canvas) return canvas;
    const r = HALO_SIZE / 2;
    canvas = document.createElement("canvas");
    canvas.width = HALO_SIZE;
    canvas.height = Math.ceil(HALO_SIZE * HALO_RATIO);
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(r, r * HALO_RATIO, 0, r, r * HALO_RATIO, r);
    g.addColorStop(0, withAlpha(color, 0.26));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(r, r * HALO_RATIO, r, r * HALO_RATIO, 0, 0, Math.PI * 2);
    ctx.fill();
    halos.set(color, canvas);
    return canvas;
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
    ctx.drawImage(getHalo(grid.color), cx - rx, cy - rx * HALO_RATIO, rx * 2, rx * 2 * HALO_RATIO);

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
