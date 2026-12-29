// --- RENDU D'UNE GRILLE EN ÎLE VOLANTE (VUE DE FACE 3/4, style Sprout Lands) ---
// Chaque case montre sa face supérieure (herbe) et sa face avant (liseré d'herbe, terre, roche).
// Les cases du bord avant portent le dessous rocheux de l'île (bande droite puis pointe déchiquetée).
// Les rangées sont dessinées de l'arrière vers l'avant, avec les entités intercalées
// pour que les cases plus hautes situées devant les masquent correctement.
//
// Performance : la partie fixe de chaque rangée (faces, décor, roche) est pré-dessinée une fois
// dans un canvas hors écran (voir getRowLayers) ; seuls les états animés (attaque, déplacement,
// sélection, drapeau, halo) sont redessinés à chaque image.
//
// Modules : geometry (dimensions), tileSprites (partie fixe, sprites Blender), tileFaces (partie fixe, dessin de secours), tileState (états animés), ambiance (halo, drapeau).

import { ThemeColors } from '../../core/config.js';
import { getTileColors } from '../../data/tileTypes.js';
import { VIEW } from '../projection.js';
import { ISLAND, isFrontEdge } from './geometry.js';
import { spritesReady, densityStep } from '../sprites.js';
import { drawFront, drawTop } from './tileFaces.js';
import { drawTileSprite } from './tileSprites.js';
import { drawTileState, drawDamageLabels } from './tileState.js';
import { drawAura, drawFlag } from './ambiance.js';

/**
 * Pré-dessine la partie fixe de chaque rangée dans un canvas hors écran.
 * Les calques sont en coordonnées locales (grille placée en 0, 0) : déplacer l'île ne les invalide pas,
 * seul un changement de taille de case, de densité de pixels ou de cases (grid.layerVersion) les recrée.
 * @param {Grid} grid : Grille
 * @param {number} scale : Densité de pixels du contexte cible
 * @return {Array<{canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number}|null>} Un calque par rangée
 */
function getRowLayers(grid, scale) {
    const cs = grid.cellSize;
    const sprites = spritesReady();
    const key = `${sprites}|${cs}|${scale}|${grid.layerVersion || 0}|${ThemeColors.version || 0}`;
    if (grid._layers && grid._layersKey === key) return grid._layers;

    const local = Object.create(grid);
    const pad = Math.ceil(cs * 0.08) + 2;
    grid._layers = grid.tiles.map((row, r) => {
        const tiles = row.filter(t => t.active);
        if (!tiles.length) return null;
        const maxH = Math.max(...tiles.map(t => t.height));
        const underside = tiles.some(t => isFrontEdge(grid, t)) ? (sprites ? grid.maxDepth : ISLAND.BAND + Math.max(...tiles.map(t => t.depth))) : 0;

        // Bornes de la rangée en coordonnées locales
        const x = -Math.ceil(pad * scale) / scale, w = grid.cols * cs + pad * 2;
        const y = Math.floor((r * VIEW.ROW_RATIO * cs - maxH * VIEW.LEVEL_RATIO * cs - pad) * scale) / scale;
        const h = Math.ceil((r + 1) * VIEW.ROW_RATIO * cs + underside * cs) + pad - y;

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(w * scale));
        canvas.height = Math.max(1, Math.ceil(h * scale));
        const lc = canvas.getContext("2d");
        lc.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        local.x = 0; local.y = 0;
        const snap = {
            pixel: 1 / scale,
            x: v => Math.round((v - x) * scale) / scale + x,
            y: v => Math.round((v - y) * scale) / scale + y
        };
        tiles.forEach(tile => {
            if (sprites) return drawTileSprite(lc, local, tile, snap);
            const colors = getTileColors(tile.type);
            drawFront(lc, local, tile, colors);
            drawTop(lc, local, tile, colors);
        });
        // Taille d'affichage = taille réelle en pixels / densité (copie 1:1, sans flou)
        return { canvas, x, y, w: canvas.width / scale, h: canvas.height / scale };
    });
    grid._layersKey = key;
    return grid._layers;
}

/**
 * Dessine une grille complète en île volante, avec ses occupants
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille à dessiner
 * @param {Array<{visualRow: number, draw: Function}>} [entities=[]] : Entités posées sur la grille
 */
export function drawIsland(ctx, grid, entities = []) {
    if (grid.cellSize <= 0) return;
    ctx.save();
    drawAura(ctx, grid);

    const m = ctx.getTransform();
    // Résolution des calques arrondie par paliers de 0,5 : un zoom animé ne les recrée que 2 ou 3 fois
    const zoom = Math.hypot(m.a, m.b) || 1;
    const layers = getRowLayers(grid, densityStep(zoom));
    // Vue normale : calques posés sur des pixels entiers (nets, sans fente entre les rangées)
    const align = (v, origin) => zoom * 2 % 1 ? v : (Math.round(v * zoom + origin) - origin) / zoom;
    const left = align(grid.x, m.e), top = align(grid.y, m.f);

    for (let r = 0; r < grid.rows; r++) {
        const layer = layers[r];
        if (layer) ctx.drawImage(layer.canvas, left + layer.x, top + layer.y, layer.w, layer.h);
        grid.tiles[r].forEach(tile => {
            if (!tile.active) return;
            drawTileState(ctx, grid, tile);
            if (tile === grid.flagTile) drawFlag(ctx, grid, tile);
        });
        entities.forEach(e => {
            const row = Math.min(grid.rows - 1, Math.max(0, Math.ceil(e.visualRow - 0.01)));
            if (row === r) e.draw(ctx);
        });
    }
    drawDamageLabels(ctx, grid);
    ctx.restore();
}
