// --- SPRITES RENDUS DANS BLENDER ---
// Un seul fichier (assets/sprites.webp, généré par tools/sprites) contient tous les sprites ; leurs positions
// sont dans spriteAtlas.js. Tant qu'il n'est pas chargé (ou s'il est absent), les modules de rendu gardent
// leur dessin vectoriel : le jeu démarre sans attendre. Ajouter ?sprites=off à l'URL force ce dessin.
//
// Performance : l'atlas n'est jamais copié directement à chaque image. Il sert à remplir des petits canvas
// à la taille exacte de l'écran (calques des îles, corps des personnages, getSprite ci-dessous).

import { SpriteFrames } from './spriteAtlas.js';

const CACHE_MAX = 64;
const SIZE_STEP = 8;      // Tailles arrondies (px) : un zoom animé ne recrée pas les sprites à chaque image

let atlas = null;
const cache = new Map();
const listeners = [];

/**
 * Densité de pixels arrondie au palier de 0,5 supérieur (tolérance : un zoom de 1,0000001 compte pour 1)
 * @param {number} scale : Densité réelle
 * @return {number} Densité à utiliser pour pré-dessiner
 */
export const densityStep = scale => Math.max(0.5, Math.ceil(scale * 2 - 0.01) / 2);

/** Vrai quand les sprites sont utilisables */
export const spritesReady = () => atlas !== null;

/**
 * Appelle une fonction quand les sprites sont chargés (pour redessiner ce qui était en cache)
 * @param {Function} callback : Fonction à appeler
 */
export function onSpritesReady(callback) {
    if (atlas) callback();
    else listeners.push(callback);
}

/**
 * Charge l'atlas en arrière-plan
 */
export async function loadSprites() {
    if (new URLSearchParams(location.search).get("sprites") === "off") return;
    const image = new Image();
    image.src = "assets/sprites.webp";
    try {
        await image.decode();
    } catch (e) {
        console.warn("Sprites indisponibles, dessin vectoriel conservé.", e);
        return;
    }
    atlas = image;
    listeners.splice(0).forEach(callback => callback());
}

/**
 * Copie un sprite de l'atlas (à réserver au remplissage des caches)
 * @param {CanvasRenderingContext2D} ctx : Contexte cible
 * @param {string} name : Nom du sprite (voir spriteAtlas.js)
 * @param {number} x : Position horizontale
 * @param {number} y : Position verticale
 * @param {number} w : Largeur
 * @param {number} h : Hauteur
 * @param {number} [from=0] : Début de la portion à copier, en hauteur (0..1)
 * @param {number} [to=1] : Fin de cette portion (0..1)
 * @param {number} [trim=0] : Pixels de l'atlas ignorés à gauche et à droite (bords adoucis par la compression)
 */
export function blitSprite(ctx, name, x, y, w, h, from = 0, to = 1, trim = 0) {
    const [sx, sy, sw, sh] = SpriteFrames[name];
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(atlas, sx + trim, sy + sh * from, sw - trim * 2, sh * (to - from), x, y, w, h);
}

/**
 * Copie un sprite teinté : passe "_tint" (ombrage neutre) multipliée par la couleur, puis passe "_ink" (contour, reflets).
 * Le contexte doit être vierge : le mélange concerne tout son contenu.
 */
export function blitTinted(ctx, name, color, x, y, w, h) {
    blitSprite(ctx, `${name}_tint`, x, y, w, h);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "destination-in";
    blitSprite(ctx, `${name}_tint`, x, y, w, h);
    ctx.globalCompositeOperation = "source-over";
    blitSprite(ctx, `${name}_ink`, x, y, w, h);
}

/**
 * Sprite prêt à afficher à chaque image, mis à l'échelle (et teinté) une seule fois
 * @param {string} name : Nom du sprite (sans suffixe s'il est teinté)
 * @param {number} pixels : Largeur voulue en pixels réels
 * @param {string|null} [color=null] : Couleur de la teinte
 * @return {HTMLCanvasElement} Canvas à passer à drawImage
 */
export function getSprite(name, pixels, color = null) {
    const width = Math.max(SIZE_STEP, Math.ceil(pixels / SIZE_STEP) * SIZE_STEP);
    const key = `${name}|${width}|${color}`;
    let canvas = cache.get(key);
    if (canvas) {
        // Remis en fin de file : le moins récemment utilisé est évincé en premier
        cache.delete(key);
        cache.set(key, canvas);
        return canvas;
    }
    const [, , sw, sh] = SpriteFrames[color ? `${name}_tint` : name];
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(1, Math.round(width * sh / sw));
    const ctx = canvas.getContext("2d");
    if (color) blitTinted(ctx, name, color, 0, 0, canvas.width, canvas.height);
    else blitSprite(ctx, name, 0, 0, canvas.width, canvas.height);
    cache.set(key, canvas);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return canvas;
}
