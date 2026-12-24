// --- TUTORIEL SUR LE CANVAS ---
// Cadrage de la caméra et cadres animés selon l'étape en cours (la logique : js/gameplay/tutorial.js).

import { GameConfig, ThemeColors } from '../core/config.js';
import { getQueueDimensions, getQueuePosition } from './queue.js';
import { METRONOME_LENGTH } from './metronome.js';

/**
 * Cadrage de la caméra par étape (voir getCameraFocus) : zooms ponctuels pour guider le regard,
 * retour à la vue d'ensemble quand le joueur doit voir les deux îles ou le HUD.
 *  avatar / island     : le joueur ou son île   (oppAvatar / oppIsland : l'adversaire)
 *  metronome           : le métronome du mode BPM
 *  oppQueue            : l'île adverse et la file d'attente des attaques qui la visent
 */
const CAMERA_STEPS = {
    2: "avatar", 3: "island", 4: "oppAvatar",
    9: "island", 11: "oppIsland", 13: "oppIsland",
    21: "metronome", 22: "island", 24: "oppQueue", 25: "oppQueue"
};

/**
 * Zone du monde que la caméra doit cadrer à l'étape actuelle
 * @param {GameEngine} engine : Moteur de jeu
 * @return {{left: number, right: number, top: number, bottom: number}|null} Zone (null = vue d'ensemble)
 */
export function getCameraFocus(engine) {
    const { gridPlayer1: g1, gridPlayer2: g2, p1, p2, renderer, tutorial } = engine;
    const island = g => {
        const b = g.getBounds();
        return { left: b.left, right: b.right, top: b.groundTop - g.cellSize * 0.6, bottom: b.ground + g.cellSize * 0.25 };
    };
    switch (CAMERA_STEPS[tutorial.step]) {
        case "avatar": return avatarRect(g1, p1, 0.9);
        case "oppAvatar": return avatarRect(g2, p2, 0.9);
        case "island": return island(g1);
        case "oppIsland": return island(g2);
        case "metronome": {
            const c = renderer.getMetronomeCenter(), r = METRONOME_LENGTH * 0.75;
            return { left: c.x - r, right: c.x + r, top: c.y - r, bottom: c.y + r };
        }
        case "oppQueue": {
            const rect = island(g2), size = GameConfig.BPM_QUEUE_SIZE;
            if (size > 0) rect.left = Math.min(rect.left, getQueuePosition(g2, getQueueDimensions(g2, renderer.height, size), "left").x);
            return rect;
        }
        default: return null;
    }
}

/**
 * Dessine un cadre ou cercle animé autour des éléments présentés sur le canvas.
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
 * @param {GameEngine} engine : Moteur de jeu
 */
export function drawHighlight(ctx, engine) {
    const { gridPlayer1: g1, gridPlayer2: g2, p1, p2, tutorial: { step } } = engine;
    if (step < 2 || step > 4) return;
    ctx.save();
    ctx.strokeStyle = ThemeColors.HIGHLIGHT;
    ctx.lineWidth = 3;
    ctx.setLineDash([15, 10]);
    ctx.lineDashOffset = -(Date.now() / 100);
    ctx.beginPath();
    if (step === 3) {
        const pad = g1.cellSize * 0.15;
        const b = g1.getBounds();
        ctx.roundRect(b.left - pad, b.groundTop - pad, b.right - b.left + pad * 2, b.ground - b.groundTop + pad * 2, 10);
    } else {
        const r = avatarRect(step === 2 ? g1 : g2, step === 2 ? p1 : p2, 0.42);
        ctx.ellipse((r.left + r.right) / 2, (r.top + r.bottom) / 2, (r.right - r.left) / 2, (r.bottom - r.top) / 2, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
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
