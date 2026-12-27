// --- PERSONNAGE MODULAIRE ---
// Un personnage = une apparence { shape, face, cheeks, feet, accessory, color } assemblée à partir de modules :
//  - forme      : shapes.js      (contour du corps + points d'accroche)
//  - visage     : faces.js       (yeux, bouche)
//  - joues      : cheeks.js      (deux, une seule ou aucune)
//  - pieds      : feet.js        (facultatifs)
//  - accessoire : accessories.js (sur la tête ou sur le côté)
//  - couleur    : n'importe quelle couleur hexadécimale (CharacterColors = nuancier proposé)
// Changer un élément = changer une clé de l'apparence : drawCharacter s'occupe de l'assemblage.

import { BodyShapes } from './shapes.js';
import { Faces } from './faces.js';
import { Cheeks } from './cheeks.js';
import { Feet } from './feet.js';
import { Accessories } from './accessories.js';
import { shade } from '../color.js';
import { spritesReady, onSpritesReady, densityStep } from '../sprites.js';
import { drawBodySprite, drawAccessorySprite, BODY_FOOT } from './sprites.js';

export { BodyShapes, Faces, Cheeks, Feet, Accessories };

/** Nuancier proposé dans le menu de personnalisation (palette inspirée de Sprout Lands) */
export const CharacterColors = ["#8FB34A", "#C4707E", "#7FA8D6", "#E6C35C", "#A58BC9", "#E79F6E", "#7CC4A4", "#B3ADA0"];

export const DEFAULT_APPEARANCE = { shape: "slime", face: "happy", cheeks: "both", feet: "round", accessory: "sprout", color: CharacterColors[0] };

const INK = "#4E3442";

/**
 * Complète et valide une apparence (les éléments inconnus sont remplacés par ceux par défaut)
 * @param {Object} [appearance={}] : Apparence partielle
 * @param {Object} [defaults=DEFAULT_APPEARANCE] : Valeurs de repli
 * @return {{shape: string, face: string, cheeks: string, feet: string, accessory: string, color: string}} Apparence complète
 */
export function normalizeAppearance(appearance = {}, defaults = DEFAULT_APPEARANCE) {
    const a = { ...DEFAULT_APPEARANCE, ...defaults, ...(appearance || {}) };
    // L'apparence peut venir du réseau : seules les clés propres aux registres sont acceptées
    const pick = (registry, key) => Object.hasOwn(registry, a[key]) ? a[key] : DEFAULT_APPEARANCE[key];
    return {
        shape: pick(BodyShapes, "shape"),
        face: pick(Faces, "face"),
        cheeks: pick(Cheeks, "cheeks"),
        feet: pick(Feet, "feet"),
        accessory: pick(Accessories, "accessory"),
        color: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(a.color) ? a.color : DEFAULT_APPEARANCE.color
    };
}

// --- CACHE DE SPRITES ---
// Le corps et le visage sont pré-dessinés une fois par (apparence, taille en pixels, flash, clignement)
// dans un petit canvas hors écran : chaque image ne fait plus qu'un drawImage (+ l'accessoire animé).
const SPRITE_CACHE_MAX = 48;
const spriteCache = new Map();
onSpritesReady(() => spriteCache.clear());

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

    Feet[look.feet](ctx, g, { ink: INK, line, fill: body });
    Faces[look.face](ctx, shape.anchors(g), { cx: g.cx, ink: INK, blink, line, cheeks: Cheeks[look.cheeks] });
}

/**
 * Sprite pré-dessiné du corps + visage, ancré aux pieds
 * @return {{canvas: HTMLCanvasElement, ox: number, oy: number, w: number, h: number}} Sprite et position des pieds
 */
function getBodySprite(shape, look, size, line, scale, hurt, blink) {
    // Densité par paliers de 0,5 : un zoom animé ne recrée le sprite que 2 ou 3 fois
    if (spritesReady()) scale = densityStep(scale);
    const px = Math.max(1, Math.round(size * scale));
    // Une même image peut servir à deux tailles (60 px zoomés 2 fois = 80 px zoomés 1,5 fois) : elle est donc
    // mémorisée sans taille d'affichage, celle-ci étant recalculée à chaque appel (voir place)
    const linePx = Math.round(line * scale * 4) / 4;
    const place = canvas => ({
        canvas,
        ox: size * 0.75,
        oy: size * 1.35 - (spritesReady() ? size * BODY_FOOT : linePx * 2 * size / px),
        w: canvas.width * size / px,
        h: canvas.height * size / px
    });
    const key = `${look.shape}|${look.face}|${look.cheeks}|${look.feet}|${look.color}|${px}|${linePx}|${hurt ? 1 : 0}|${blink ? 1 : 0}`;
    const cached = spriteCache.get(key);
    if (cached) {
        // Remis en fin de file : le moins récemment utilisé est évincé en premier
        spriteCache.delete(key);
        spriteCache.set(key, cached);
        return place(cached);
    }

    // Dessin directement en pixels de l'image
    const w = px * 1.5, h = px * 1.35;
    const ox = w / 2, oy = h - (spritesReady() ? px * BODY_FOOT : linePx * 2);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w);
    canvas.height = Math.ceil(h);
    const sc = canvas.getContext("2d");
    const rx = px / 2, ry = rx * 0.88;
    const g = { cx: ox, cy: oy - ry, rx, ry };
    if (spritesReady()) drawBodySprite(sc, look, shape.anchors(g), { w, h, cx: ox, size: px, scale: 1, hurt, blink });
    else drawBody(sc, shape, look, g, linePx, hurt, blink);

    spriteCache.set(key, canvas);
    if (spriteCache.size > SPRITE_CACHE_MAX) spriteCache.delete(spriteCache.keys().next().value);
    return place(canvas);
}

/**
 * Dessine un personnage
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Object} opts : Options de rendu
 * @param {number} opts.x : Position horizontale (centre)
 * @param {number} opts.y : Position du sol (sous les pieds)
 * @param {number} opts.size : Largeur du corps en pixels
 * @param {Object} opts.appearance : Apparence complète, déjà validée par normalizeAppearance
 * @param {number} [opts.hop=0] : Décalage vertical (saut) en pixels
 * @param {number} [opts.squash=0] : Écrasement (-1..1), positif = plus large
 * @param {boolean} [opts.hurt=false] : Flash de dégâts (corps blanc)
 * @param {boolean} [opts.shadow=true] : Ombre au sol
 * @param {number} [opts.t=Date.now()] : Temps (animations)
 */
export function drawCharacter(ctx, { x, y, size, appearance: look, hop = 0, squash = 0, hurt = false, shadow = true, t = Date.now() }) {
    if (size <= 0) return;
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
    if (spritesReady()) drawAccessorySprite(ctx, look, anchors, { size, scale, t });
    else Accessories[look.accessory](ctx, anchors, { ink: INK, line, size, t });

    ctx.restore();
}
