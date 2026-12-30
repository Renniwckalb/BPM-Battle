// --- MÉTRONOME DU MODE BPM (3 temps : tic, tic, boom) ---
// Planche en bois portant trois touches : horizontale sur la roche de l'île adverse (portrait),
// verticale entre les îles côte à côte (paysage) pour occuper le moins de place possible.

import { ThemeColors } from '../core/config.js';

/** Dimensions du métronome (en pixels CSS, à l'échelle 1) */
export const METRONOME = {
    KEY: 24,       // Taille d'une touche
    STEP: 36,      // Distance entre deux touches
    PAD: 14,       // Marge de la planche autour des touches (dans le sens de la longueur)
    THICK: 14      // Marge de la planche dans l'autre sens
};

/** Encombrement de la planche : longueur (sens des touches) et épaisseur */
export const METRONOME_LENGTH = METRONOME.STEP * 2 + METRONOME.KEY + METRONOME.PAD * 2;
export const METRONOME_THICKNESS = METRONOME.KEY + METRONOME.THICK;

/**
 * Dessine le métronome
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Object} p
 * @param {number} p.x : Centre X
 * @param {number} p.y : Centre Y
 * @param {number} p.beat : Temps courant (0 = boom, 1 et 2 = tic)
 * @param {boolean} [p.vertical=false] : Touches empilées de haut en bas
 * @param {number} [p.scale=1] : Échelle
 * @param {string} [p.label] : Tempo affiché à droite de la planche, ou dessous si elle est debout (ex : "80 BPM")
 */
export function drawMetronome(ctx, { x, y, beat, vertical = false, scale = 1, label }) {
    const { KEY, STEP } = METRONOME;
    const lit = beat === 0 ? 3 : beat;
    const w = vertical ? METRONOME_THICKNESS : METRONOME_LENGTH;
    const h = vertical ? METRONOME_LENGTH : METRONOME_THICKNESS;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    x = y = 0;
    // Planche en bois et son ombre
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2 + 4, w, h, 8);
    ctx.fillStyle = "rgba(10, 14, 34, 0.5)";
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 8);
    ctx.fillStyle = ThemeColors.SURFACE_BORDER;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ThemeColors.OUTLINE;
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * STEP;
        const kx = (vertical ? x : x + offset) - KEY / 2;
        const ky = (vertical ? y + offset : y) - KEY / 2;
        const on = i < lit;
        const press = on ? 2 : 0;

        ctx.beginPath();
        ctx.roundRect(kx, ky + 3, KEY, KEY, 5);
        ctx.fillStyle = "rgba(78, 52, 66, 0.45)";
        ctx.fill();

        ctx.beginPath();
        ctx.roundRect(kx, ky + press, KEY, KEY, 5);
        ctx.fillStyle = on ? (i === 2 ? ThemeColors.DANGER : ThemeColors.ACCENT) : ThemeColors.SURFACE;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = ThemeColors.OUTLINE;
        ctx.stroke();

        if (on) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
            ctx.fillRect(kx + 4, ky + press + 4, KEY - 8, 3);
        }
    }

    if (label) {
        ctx.font = "600 13px 'Fredoka', 'Pixelify Sans', sans-serif";
        ctx.textAlign = vertical ? "center" : "left";
        ctx.textBaseline = vertical ? "top" : "middle";
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeStyle = ThemeColors.OUTLINE;
        ctx.fillStyle = ThemeColors.SURFACE;
        // Debout, la planche est étroite : valeur et unité sur deux lignes
        (vertical ? label.split(" ") : [label]).forEach((line, i) => {
            const lx = vertical ? x : x + w / 2 + 7;
            const ly = vertical ? y + h / 2 + 6 + i * 15 : y;
            ctx.strokeText(line, lx, ly);
            ctx.fillText(line, lx, ly);
        });
    }
    ctx.restore();
}
