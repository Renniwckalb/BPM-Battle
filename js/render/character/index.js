// --- PERSONNAGE MODULAIRE ---
// Un personnage = une apparence { shape, face, accessory, color } assemblée à partir de modules :
//  - forme      : shapes.js      (contour du corps + points d'accroche)
//  - visage     : faces.js       (yeux, bouche, joues)
//  - accessoire : accessories.js (sur la tête ou sur le côté)
//  - couleur    : n'importe quelle couleur hexadécimale (CharacterColors = nuancier proposé)
// Changer un élément = changer une clé de l'apparence : drawCharacter s'occupe de l'assemblage.

import { BodyShapes } from './shapes.js';
import { Faces } from './faces.js';
import { Accessories } from './accessories.js';
import { shade } from '../color.js';

export { BodyShapes, Faces, Accessories };

/** Nuancier proposé dans le menu de personnalisation (palette inspirée de Sprout Lands) */
export const CharacterColors = ["#8FB34A", "#C4707E", "#7FA8D6", "#E6C35C", "#A58BC9", "#E79F6E", "#7CC4A4", "#B3ADA0"];

export const DEFAULT_APPEARANCE = { shape: "slime", face: "happy", accessory: "sprout", color: CharacterColors[0] };

const INK = "#4E3442";

/**
 * Complète et valide une apparence (les éléments inconnus sont remplacés par ceux par défaut)
 * @param {Object} [appearance={}] : Apparence partielle
 * @param {Object} [defaults=DEFAULT_APPEARANCE] : Valeurs de repli
 * @return {{shape: string, face: string, accessory: string, color: string}} Apparence complète
 */
export function normalizeAppearance(appearance = {}, defaults = DEFAULT_APPEARANCE) {
    const a = { ...DEFAULT_APPEARANCE, ...defaults, ...(appearance || {}) };
    return {
        shape: BodyShapes[a.shape] ? a.shape : DEFAULT_APPEARANCE.shape,
        face: Faces[a.face] ? a.face : DEFAULT_APPEARANCE.face,
        accessory: Accessories[a.accessory] ? a.accessory : DEFAULT_APPEARANCE.accessory,
        color: /^#[0-9a-fA-F]{3,6}$/.test(a.color) ? a.color : DEFAULT_APPEARANCE.color
    };
}

// --- CACHE DE SPRITES ---
// Le corps et le visage sont pré-dessinés une fois par (apparence, taille en pixels, flash, clignement)
// dans un petit canvas hors écran : chaque image ne fait plus qu'un drawImage (+ l'accessoire animé).
const SPRITE_CACHE_MAX = 48;
const spriteCache = new Map();

/**
 * Dessine le corps (couleur, ombrage, contour, reflet) et le visage d'un personnage
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Object} shape : Forme (BodyShapes)
 * @param {Object} look : Apparence complète
 * @param {{cx: number, cy: number, rx: number, ry: number}} g : Géométrie du corps
 * @param {number} line : Épaisseur du trait
 * @param {boolean} hurt : Flash de dégâts
 * @param {boolean} blink : Yeux fermés
 */
function drawBody(ctx, shape, look, g, line, hurt, blink) {
    const body = hurt ? "#FFFFFF" : look.color;
    shape.path(ctx, g);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.save();
    shape.path(ctx, g);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(g.cx + g.rx * 0.2, g.cy + g.ry * 1.05, g.rx * 1.3, g.ry * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(body, -0.18);
    ctx.fill();
    ctx.restore();

    shape.path(ctx, g);
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(g.cx - g.rx * 0.5, g.cy - g.ry * 0.5, g.rx * 0.15, g.ry * 0.2, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fill();

    Faces[look.face](ctx, shape.anchors(g), { cx: g.cx, ink: INK, blink, line });
}

/**
 * Sprite pré-dessiné du corps + visage, ancré aux pieds
 * @return {{canvas: HTMLCanvasElement, ox: number, oy: number, w: number, h: number}} Sprite et position des pieds
 */
function getBodySprite(shape, look, size, line, scale, hurt, blink) {
    const px = Math.max(1, Math.round(size * scale));
    const key = `${look.shape}|${look.face}|${look.color}|${px}|${hurt ? 1 : 0}|${blink ? 1 : 0}`;
    let sprite = spriteCache.get(key);
    if (sprite) {
        // Remis en fin de file : le moins récemment utilisé est évincé en premier
        spriteCache.delete(key);
        spriteCache.set(key, sprite);
        return sprite;
    }

    const w = size * 1.5, h = size * 1.35;
    const ox = w / 2, oy = h - line * 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const sc = canvas.getContext("2d");
    sc.setTransform(scale, 0, 0, scale, 0, 0);
    const rx = size / 2, ry = rx * 0.88;
    drawBody(sc, shape, look, { cx: ox, cy: oy - ry, rx, ry }, line, hurt, blink);

    sprite = { canvas, ox, oy, w: canvas.width / scale, h: canvas.height / scale };
    spriteCache.set(key, sprite);
    if (spriteCache.size > SPRITE_CACHE_MAX) spriteCache.delete(spriteCache.keys().next().value);
    return sprite;
}

/**
 * Dessine un personnage
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Object} opts : Options de rendu
 * @param {number} opts.x : Position horizontale (centre)
 * @param {number} opts.y : Position du sol (sous les pieds)
 * @param {number} opts.size : Largeur du corps en pixels
 * @param {Object} opts.appearance : Apparence { shape, face, accessory, color }
 * @param {number} [opts.hop=0] : Décalage vertical (saut) en pixels
 * @param {number} [opts.squash=0] : Écrasement (-1..1), positif = plus large
 * @param {boolean} [opts.hurt=false] : Flash de dégâts (corps blanc)
 * @param {boolean} [opts.shadow=true] : Ombre au sol
 * @param {number} [opts.t=Date.now()] : Temps (animations)
 */
export function drawCharacter(ctx, { x, y, size, appearance, hop = 0, squash = 0, hurt = false, shadow = true, t = Date.now() }) {
    if (size <= 0) return;
    const look = normalizeAppearance(appearance);
    const shape = BodyShapes[look.shape];
    const line = Math.max(1.5, size * 0.055);
    const rx = size / 2, ry = rx * 0.88;
    const blink = (t % 3400) < 130;
    const m = ctx.getTransform();
    const scale = Math.hypot(m.a, m.b) || 1;

    ctx.save();

    // Ombre au sol (rétrécit pendant le saut)
    if (shadow) {
        const k = 1 - Math.min(0.5, hop / (size * 1.5));
        ctx.beginPath();
        ctx.ellipse(x, y, rx * (1 + squash) * 0.85 * k, rx * (1 + squash) * 0.32 * k, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(30, 24, 48, 0.35)";
        ctx.fill();
    }

    // Corps + visage (sprite en cache), écrasé autour des pieds
    ctx.translate(x, y - hop);
    ctx.scale(1 + squash, 1 - squash);
    const sprite = getBodySprite(shape, look, size, line, scale, hurt, blink);
    ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.w, sprite.h);

    // Accessoire (animé) dessiné en direct par-dessus
    const anchors = shape.anchors({ cx: 0, cy: -ry, rx, ry });
    Accessories[look.accessory](ctx, anchors, { ink: INK, line, size, t });

    ctx.restore();
}
