// --- PERSONNAGE EN SPRITES (rendus Blender, voir js/render/sprites.js) ---
// Mêmes points d'accroche que le dessin vectoriel (shapes.js). Les cadres ci-dessous sont ceux
// des rendus de tools/sprites/render.py, en largeurs de corps.

import { shade } from '../color.js';
import { Cheeks } from './cheeks.js';
import { blitSprite, blitTinted, getSprite } from '../sprites.js';

/** Distance entre les pieds et le bas du cadre du corps */
export const BODY_FOOT = 0.11;

const FACE = { left: 0.4, top: 0.2, w: 0.8, h: 0.48 };
const CHEEK = { dx: 0.32, dy: 0.093, w: 0.16, h: 0.11 };   // Centre par rapport au milieu des yeux, et cadre
const ACC = { left: 0.55, top: 0.56, w: 1.1, h: 0.78 };

/** Ajustements par forme : le bloc est vu légèrement de dessus (visage et accessoire plus bas) */
const SHAPE_OFFSETS = { block: { face: 0.05, acc: 0.07 } };

/** Visage un peu plus bas que le dessin vectoriel : proportions plus mignonnes */
const FACE_DROP = 0.03;

/**
 * Dessine corps + pieds + joues + visage dans un canvas vierge de la taille du cadre
 */
export function drawBodySprite(ctx, look, anchors, { w, h, cx, size, scale, hurt, blink }) {
    // Teinte un peu éclaircie : l'ombrage du rendu l'assombrit ensuite
    const tint = hurt ? "#FFFFFF" : shade(look.color, 0.14);
    blitTinted(ctx, `body_${look.shape}`, tint, 0, 0, w, h);
    if (look.feet !== "none") ctx.drawImage(getSprite(`feet_${look.feet}`, w * scale, tint), 0, 0, w, h);
    const closed = blink && look.face !== "sleepy" ? "_blink" : "";
    const y = anchors.eyeY + (FACE_DROP + (SHAPE_OFFSETS[look.shape]?.face || 0)) * size;
    Cheeks[look.cheeks].forEach(side => {
        blitSprite(ctx, "cheek", cx + (side * CHEEK.dx - CHEEK.w / 2) * size, y + (CHEEK.dy - CHEEK.h / 2) * size, CHEEK.w * size, CHEEK.h * size);
    });
    blitSprite(ctx, `face_${look.face}${closed}`, cx - FACE.left * size, y - FACE.top * size, FACE.w * size, FACE.h * size);
}

/**
 * Dessine l'accessoire sur le personnage (repère placé aux pieds)
 */
export function drawAccessorySprite(ctx, look, anchors, { size, scale, t }) {
    if (look.accessory === "none") return;
    const a = look.accessory === "bow" ? anchors.side : anchors.top;
    const sprite = getSprite(`acc_${look.accessory}`, ACC.w * size * scale);
    ctx.save();
    ctx.translate(a.x, a.y + (SHAPE_OFFSETS[look.shape]?.acc || 0) * size);
    if (look.accessory === "sprout") ctx.rotate(Math.sin(t / 500) * 0.12);
    ctx.drawImage(sprite, -ACC.left * size, -ACC.top * size, ACC.w * size, ACC.h * size);
    ctx.restore();
}
