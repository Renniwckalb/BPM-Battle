// --- FILE D'ATTENTE DES ACTIONS (MODE BPM) ---
// Une mini-carte par action à venir, toujours à gauche de la grille (place disponible : grid.queueBox, voir layout.js).

import { ThemeColors } from '../core/config.js';
import { getAttackCells } from '../data/attacks.js';
import { LAYOUT } from './layout.js';

/**
 * Calcule les dimensions d'affichage de la file d'attente selon la place disponible
 * @param {Grid} grid : Grille associée
 * @param {number} queueSize : Nombre d'emplacements
 * @return {{miniCellSize: number, boxWidth: number, boxHeight: number, slotHeight: number}} Dimensions
 */
export function getQueueDimensions(grid, queueSize) {
    const spacing = 14;
    const { width, height } = grid.queueBox;
    const slotCell = ((height + spacing) / queueSize - spacing) / grid.rows;
    const miniCellSize = Math.max(4, Math.min(slotCell, width / grid.cols));
    const boxWidth = grid.cols * miniCellSize;
    const boxHeight = grid.rows * miniCellSize;
    return { miniCellSize, boxWidth, boxHeight, slotHeight: boxHeight + spacing };
}

/**
 * Position de départ de la file : à gauche de l'île, alignée sur le haut du sol
 * @param {Grid} grid : Grille associée
 * @param {{boxWidth: number}} dims : Dimensions de la file
 * @return {{x: number, y: number}} Coin haut-gauche
 */
export function getQueuePosition(grid, dims) {
    const b = grid.getBounds();
    return { x: Math.max(6, b.left - dims.boxWidth - LAYOUT.QUEUE_GAP), y: b.groundTop };
}

// Cases touchées par chaque attaque de la file : calculées une fois, oubliées avec l'attaque
const targetsOf = new WeakMap();

/**
 * Cases touchées par une attaque de la file détaillée
 * @param {Object|null} act : Attaque (jamais modifiée une fois dans la file)
 * @param {Grid} grid : Grille visée
 * @return {Set<number>|null} Positions (tile.ptr), ou null si l'emplacement est vide
 */
function getTargets(act, grid) {
    if (!act) return null;
    let targets = targetsOf.get(act);
    if (!targets) {
        targets = new Set(getAttackCells(act, grid.cols, grid.rows).map(t => t.row * grid.cols + t.col));
        targetsOf.set(act, targets);
    }
    return targets;
}

/**
 * Dessine un emplacement de la file
 */
function drawSlot(ctx, grid, act, x, y, dims, playerColor, showMiniGrid, alpha) {
    const { miniCellSize, boxWidth, boxHeight } = dims;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Cadre en bois
    ctx.beginPath();
    ctx.roundRect(x - 4, y - 4, boxWidth + 8, boxHeight + 8, 6);
    ctx.fillStyle = ThemeColors.SURFACE_BORDER;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ThemeColors.OUTLINE;
    ctx.stroke();

    if (showMiniGrid) {
        const targeted = getTargets(act, grid);
        const targetColor = act && act.type === "attaque_normale" ? playerColor : ThemeColors.DANGER;
        for (let r = 0; r < grid.rows; r++) {
            for (let c = 0; c < grid.cols; c++) {
                const tile = grid.tiles[r][c];
                if (!tile || !tile.active) continue;
                ctx.fillStyle = targeted?.has(tile.ptr) ? targetColor : ThemeColors.SURFACE;
                ctx.fillRect(x + c * miniCellSize + 1, y + r * miniCellSize + 1, miniCellSize - 2, miniCellSize - 2);
            }
        }
    } else {
        ctx.beginPath();
        ctx.roundRect(x, y, boxWidth, boxHeight, 4);
        ctx.fillStyle = ThemeColors.SURFACE;
        ctx.fill();

        if (act) {
            const size = Math.min(boxWidth, boxHeight);
            const cx = x + boxWidth / 2, cy = y + boxHeight / 2;
            ctx.beginPath();
            if (act.type === "attaque_normale") {
                ctx.arc(cx, cy, size / 3, 0, Math.PI * 2);
                ctx.fillStyle = playerColor;
            } else if (act.type === "attaque_ultime") {
                // Ultime : losange
                const d = size * 0.42;
                ctx.moveTo(cx, cy - d); ctx.lineTo(cx + d, cy); ctx.lineTo(cx, cy + d); ctx.lineTo(cx - d, cy);
                ctx.closePath();
                ctx.fillStyle = ThemeColors.HIGHLIGHT;
            } else {
                ctx.roundRect(cx - size / 3, cy - size / 3, size * 2 / 3, size * 2 / 3, 4);
                ctx.fillStyle = ThemeColors.DANGER;
            }
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = ThemeColors.OUTLINE;
            ctx.stroke();
        }
    }
    ctx.restore();
}

/**
 * Dessine la file d'attente complète à gauche d'une grille
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille associée
 * @param {Array<Object|null>} queue : Actions en attente
 * @param {Object} options : { queueSize, playerColor, slideAnim, direction, showMiniGrid }
 */
export function drawQueue(ctx, grid, queue, { queueSize, playerColor, slideAnim = 0, direction = "up", showMiniGrid = false }) {
    if (!queue || queueSize === 0) return;
    const dims = getQueueDimensions(grid, queueSize);
    const pos = getQueuePosition(grid, dims);

    for (let i = 0; i < queueSize; i++) {
        const displayIndex = (direction === "down") ? (queueSize - 1 - i) : i;
        const y = pos.y + (displayIndex + (direction === "down" ? -slideAnim : slideAnim)) * dims.slotHeight;
        // La dernière action ajoutée apparaît en fondu
        const alpha = i === queueSize - 1 ? 1 - slideAnim : 1;
        drawSlot(ctx, grid, queue[i], pos.x, y, dims, playerColor, showMiniGrid, alpha);
    }
}

/**
 * Cadre pointillé animé autour d'une file d'attente (tutoriel BPM)
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
 * @param {Grid} grid : Grille dont la file est mise en évidence
 * @param {Object} options : { queueSize }
 */
export function drawQueueHighlight(ctx, grid, { queueSize }) {
    const dims = getQueueDimensions(grid, queueSize);
    const pos = getQueuePosition(grid, dims);
    const totalHeight = (queueSize - 1) * dims.slotHeight + dims.boxHeight;
    ctx.save();
    ctx.strokeStyle = ThemeColors.HIGHLIGHT;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -(Date.now() / 60);
    ctx.globalAlpha = 0.5 + Math.abs(Math.sin(Date.now() / 250)) * 0.5;
    ctx.beginPath();
    ctx.roundRect(pos.x - 10, pos.y - 10, dims.boxWidth + 20, totalHeight + 20, 8);
    ctx.stroke();
    ctx.restore();
}
