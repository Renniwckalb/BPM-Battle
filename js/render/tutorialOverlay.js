// --- TUTORIEL SUR LE CANVAS ---
// Cadrage de la caméra, cadres animés et flèches selon l'étape en cours (champs focus, frame et marks de js/data/lessons.js).

import { GameConfig, ThemeColors } from '../core/config.js';
import { drawQueueHighlight, getQueueDimensions, getQueuePosition } from './queue.js';
import { METRONOME_LENGTH } from './metronome.js';
import { tileCorners, tracePolygon } from './projection.js';

/**
 * Zone du monde que la caméra doit cadrer à l'étape actuelle
 *  avatar / oppAvatar : le joueur ou l'adversaire
 *  metronome          : le métronome du mode BPM
 *  oppQueue           : l'île adverse et la file d'attente des attaques qui la visent
 * @param {GameEngine} engine : Moteur de jeu
 * @return {{left: number, right: number, top: number, bottom: number}|null} Zone (null = vue d'ensemble)
 */
export function getCameraFocus(engine) {
    const { gridPlayer1: g1, gridPlayer2: g2, p1, p2, renderer, tutorial } = engine;
    switch (tutorial.step?.focus) {
        case "avatar": return avatarRect(g1, p1, 0.9);
        case "oppAvatar": return avatarRect(g2, p2, 0.9);
        case "metronome": {
            const c = renderer.getMetronomeCenter(), r = METRONOME_LENGTH * renderer.metronomeScale * 0.75;
            return { left: c.x - r, right: c.x + r, top: c.y - r, bottom: c.y + r };
        }
        case "oppQueue": {
            if (g2.queueSpot) return null;   // File fixe à l'écran : la vue d'ensemble la montre déjà
            const b = g2.getBounds(), size = GameConfig.BPM_QUEUE_SIZE;
            const queue = getQueuePosition(g2, getQueueDimensions(g2, renderer.height, size), "left", size);
            return { left: Math.min(b.left, queue.x), right: b.right, top: b.groundTop - g2.cellSize * 0.6, bottom: b.ground + g2.cellSize * 0.25 };
        }
        default: return null;
    }
}

/**
 * Dessine les repères de l'étape : cadre autour de l'élément présenté, flèche sur les cases à choisir
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
 * @param {GameEngine} engine : Moteur de jeu
 */
export function drawHighlight(ctx, engine) {
    const { gridPlayer1: g1, gridPlayer2: g2, p1, p2, renderer, tutorial } = engine;
    if (!tutorial.step || tutorial.state !== "play") return;

    const frame = tutorial.step.frame;
    if (frame === "avatar") drawRing(ctx, avatarRect(g1, p1, 0.42));
    if (frame === "oppAvatar") drawRing(ctx, avatarRect(g2, p2, 0.42));
    if (frame === "myQueue" || frame === "oppQueue") {
        const grid = frame === "myQueue" ? g1 : g2;
        ctx.save();
        if (grid.queueSpot) ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);
        drawQueueHighlight(ctx, grid, { queueSize: GameConfig.BPM_QUEUE_SIZE, viewHeight: renderer.height });
        ctx.restore();
    }

    const marks = tutorial.marks;
    marks?.cells.forEach(cell => drawMark(ctx, marks.grid, cell));
}

/**
 * Ellipse en pointillés animés
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {{left: number, right: number, top: number, bottom: number}} r : Rectangle à entourer
 */
function drawRing(ctx, r) {
    ctx.save();
    ctx.strokeStyle = ThemeColors.HIGHLIGHT;
    ctx.lineWidth = 3;
    ctx.setLineDash([15, 10]);
    ctx.lineDashOffset = -(Date.now() / 100);
    ctx.beginPath();
    ctx.ellipse((r.left + r.right) / 2, (r.top + r.bottom) / 2, (r.right - r.left) / 2, (r.bottom - r.top) / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

/**
 * Case à choisir : contour et flèche qui rebondit au-dessus (au-dessus du personnage s'il y en a un)
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {{col: number, row: number}} cell : Case
 */
function drawMark(ctx, grid, { col, row }) {
    const tile = grid.getTile(col, row);
    if (!tile?.active) return;
    const cs = grid.cellSize;
    const center = grid.getCellCenter(col, row, tile.height);
    const size = Math.max(9, cs * 0.13);
    const tip = center.y - cs * (tile.occupant ? 0.72 : 0.12) - Math.abs(Math.sin(Date.now() / 260)) * cs * 0.12;

    ctx.save();
    ctx.lineJoin = "round";
    ctx.strokeStyle = ThemeColors.HIGHLIGHT;
    ctx.lineWidth = Math.max(3, cs * 0.045);
    const { back, right, front, left } = tileCorners(grid, col, row, tile.height);
    tracePolygon(ctx, [back, right, front, left]);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(center.x, tip);
    ctx.lineTo(center.x - size, tip - size);
    ctx.lineTo(center.x - size * 0.4, tip - size);
    ctx.lineTo(center.x - size * 0.4, tip - size * 2);
    ctx.lineTo(center.x + size * 0.4, tip - size * 2);
    ctx.lineTo(center.x + size * 0.4, tip - size);
    ctx.lineTo(center.x + size, tip - size);
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = ThemeColors.OUTLINE;
    ctx.stroke();
    ctx.fillStyle = ThemeColors.HIGHLIGHT;
    ctx.fill();
    ctx.restore();
}

/**
 * Rectangle autour d'un avatar (centré un peu au-dessus de sa case)
 * @param {Grid} grid : Grille de l'avatar
 * @param {Player} player : Joueur
 * @param {number} half : Demi-largeur en cases (la hauteur suit : 0,86 x)
 * @return {{left: number, right: number, top: number, bottom: number}} Rectangle
 */
function avatarRect(grid, player, half) {
    const p = grid.getCellCenter(player.visualCol, player.visualRow, player.visualLevel || 1);
    const cs = grid.cellSize, cy = p.y - cs * 0.18;
    return { left: p.x - cs * half, right: p.x + cs * half, top: cy - cs * half * 0.86, bottom: cy + cs * half * 0.86 };
}
