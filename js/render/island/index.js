// --- RENDU D'UNE GRILLE EN ÎLE VOLANTE (VUE DE FACE 3/4, style Sprout Lands) ---
// Chaque case montre sa face supérieure (herbe) et sa face avant (liseré d'herbe, terre, roche).
// Les cases du bord avant portent le dessous rocheux de l'île (bande droite puis pointe déchiquetée).
// Les rangées sont dessinées de l'arrière vers l'avant, avec les entités intercalées
// pour que les cases plus hautes situées devant les masquent correctement.
//
// Performance : la partie fixe de chaque rangée (faces, décor, roche) est pré-dessinée une fois
// dans un canvas hors écran (voir getRowLayers) ; seuls les états animés (attaque, déplacement,
// sélection, drapeau, halo) sont redessinés à chaque image.

import { ThemeColors } from '../../core/config.js';
import { getTileColors, getTileType } from '../../data/tileTypes.js';
import { VIEW, projectPoint, tileCorners, tracePolygon, seededRandom } from '../projection.js';
import { TileDecors, facePoint } from './tileDecor.js';
import { shade, withAlpha } from '../color.js';

export const ISLAND = {
    BAND: 0.32,         // Hauteur de la bande de roche droite sous le sol (en largeur de case)
    DEPTH_MIN: 0.12,    // Profondeur de la pointe sous les bords gauche/droit (en largeur de case)
    DEPTH_MAX: 0.62,    // Profondeur de la pointe au centre de l'île
    INSET: 0.18,        // Retrait de la pointe sur les côtés de l'île
    SOIL: 0.45,         // Épaisseur de la bande de terre sous le liseré (en niveaux)
    HEADROOM: 0.75      // Place au-dessus des cases pour les personnages (en largeur de case)
};

const LIP = VIEW.LIP_RATIO / VIEW.LEVEL_RATIO;   // Liseré d'herbe, en niveaux
const toLevels = cells => cells / VIEW.LEVEL_RATIO;

/** Couleurs de l'île (lues dans le CSS) */
const IslandColors = {
    get soil()     { return ThemeColors.get('--island-soil', '#C0784E'); },
    get soilDark() { return ThemeColors.get('--island-soil-dark', '#8A5E4E'); },
    get rock()     { return ThemeColors.get('--island-rock', '#9C7A92'); },
    get rockDark() { return ThemeColors.get('--island-rock-dark', '#6E5466'); },
    get line()     { return ThemeColors.get('--island-line', 'rgba(52, 36, 50, 0.55)'); }
};

/**
 * Vrai si la case (c, r) existe et est active
 */
function isActive(grid, c, r) {
    return r >= 0 && c >= 0 && r < grid.rows && c < grid.cols && grid.tiles[r][c].active;
}

/**
 * Vrai si la case est au bord avant de l'île (rien devant elle) : elle porte alors le dessous rocheux
 */
function isFrontEdge(grid, tile) {
    return !isActive(grid, tile.col, tile.row + 1);
}

/**
 * Calcule le profil du dessous de l'île (plus profond vers le centre) :
 * grid.underDepths[u] = profondeur à la frontière de colonne u, tile.depth = pointe sous la case.
 * @param {Grid} grid : Grille à préparer
 * @return {number} Profondeur maximale sous le sol (bande + pointe, en largeur de case)
 */
export function computeIslandDepths(grid) {
    const rand = seededRandom(grid.rows * 31 + grid.cols * 17 + 7);
    const span = ISLAND.DEPTH_MAX - ISLAND.DEPTH_MIN;
    grid.underDepths = Array.from({ length: grid.cols + 1 }, (_, u) =>
        ISLAND.DEPTH_MIN + span * Math.pow(Math.sin(Math.PI * u / grid.cols), 0.8) + rand() * 0.08);

    let max = 0;
    grid.tiles.forEach(row => row.forEach(tile => {
        const c = tile.col;
        tile.depth = (grid.underDepths[c] + grid.underDepths[c + 1]) / 2 + 0.04 + rand() * 0.1;
        tile.seed = Math.floor(rand() * 100000);
        if (tile.active) max = Math.max(max, tile.depth);
    }));
    return ISLAND.BAND + max;
}

/**
 * Remplit une bande horizontale de la face avant d'une case entre deux niveaux
 */
function frontBand(ctx, grid, tile, top, bottom, color) {
    const a = projectPoint(grid, tile.col, tile.row + 1, top);
    const b = projectPoint(grid, tile.col + 1, tile.row + 1, bottom);
    ctx.fillStyle = color;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
}

/**
 * Dessine la face avant d'une case (liseré d'herbe, terre, roche) et, au bord avant, le dessous de l'île
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {Object} colors : Couleurs du type de case
 */
function drawFront(ctx, grid, tile, colors) {
    const { col: c, row: r, height: h } = tile;
    const cs = grid.cellSize;
    const lipBottom = h - LIP;
    const soilBottom = Math.max(0, lipBottom - ISLAND.SOIL);

    frontBand(ctx, grid, tile, lipBottom, soilBottom, IslandColors.soil);
    frontBand(ctx, grid, tile, soilBottom, 0, IslandColors.rock);

    // Liseré sombre sous la terre + strates entre les niveaux
    const line = Math.max(1, cs * 0.014);
    const sd = projectPoint(grid, c, r + 1, soilBottom);
    ctx.fillStyle = IslandColors.soilDark;
    ctx.fillRect(sd.x, sd.y - line, cs, line * 1.5);
    ctx.fillStyle = withAlpha(IslandColors.rockDark, 0.5);
    for (let lvl = Math.floor(soilBottom); lvl >= 1; lvl--) {
        const p = projectPoint(grid, c, r + 1, lvl);
        ctx.fillRect(p.x, p.y, cs, line);
    }

    // Liseré d'herbe avec de petites gouttes qui débordent sur la terre
    frontBand(ctx, grid, tile, h, lipBottom, colors.lip);
    const rand = seededRandom(tile.seed + 3);
    const lip = projectPoint(grid, c, r + 1, lipBottom);
    ctx.fillStyle = colors.lip;
    for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(lip.x + cs * (0.15 + rand() * 0.7), lip.y, cs * (0.025 + rand() * 0.015), 0, Math.PI);
        ctx.fill();
    }

    if (isFrontEdge(grid, tile)) drawUnderside(ctx, grid, tile);

    // Séparation verticale entre colonnes
    const top = projectPoint(grid, c, r + 1, h);
    const bottom = projectPoint(grid, c, r + 1, isFrontEdge(grid, tile) ? -toLevels(ISLAND.BAND) : 0);
    ctx.fillStyle = IslandColors.line;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(top.x - line / 2, top.y, line, bottom.y - top.y);
    ctx.fillRect(top.x + cs - line / 2, top.y, line, bottom.y - top.y);
    ctx.globalAlpha = 1;
}

/**
 * Dessine le dessous rocheux sous une case du bord avant : bande droite puis pointe déchiquetée
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case du bord avant
 */
function drawUnderside(ctx, grid, tile) {
    const { col: c, row: r } = tile;
    const band = -toLevels(ISLAND.BAND);
    frontBand(ctx, grid, tile, 0, band, IslandColors.rock);

    // Les côtés de l'île (pas de voisin au bord avant) rentrent vers l'intérieur
    const sideOpen = dc => !isActive(grid, c + dc, r) || !isFrontEdge(grid, grid.tiles[r][c + dc]);
    const insL = sideOpen(-1) ? ISLAND.INSET : 0;
    const insR = sideOpen(1) ? ISLAND.INSET : 0;
    const dL = sideOpen(-1) ? ISLAND.DEPTH_MIN : grid.underDepths[c];
    const dR = sideOpen(1) ? ISLAND.DEPTH_MIN : grid.underDepths[c + 1];

    const v = r + 1;
    tracePolygon(ctx, [
        projectPoint(grid, c, v, band),
        projectPoint(grid, c + 1, v, band),
        projectPoint(grid, c + 1 - insR, v, band - toLevels(dR)),
        projectPoint(grid, c + 0.5, v, band - toLevels(tile.depth)),
        projectPoint(grid, c + insL, v, band - toLevels(dL))
    ]);
    ctx.fillStyle = IslandColors.rockDark;
    ctx.fill();

    // Arête entre la bande et la pointe
    const a = projectPoint(grid, c, v, band);
    ctx.fillStyle = withAlpha(IslandColors.line, 0.5);
    ctx.fillRect(a.x, a.y, grid.cellSize, Math.max(1, grid.cellSize * 0.012));
}

/**
 * Dessine la face supérieure d'une case et son décor
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {Object} colors : Couleurs du type de case
 */
function drawTop(ctx, grid, tile, colors) {
    const { col: c, row: r, height: h } = tile;
    const q = tileCorners(grid, c, r, h);
    const cs = grid.cellSize;
    const w = q.right.x - q.back.x, ht = q.left.y - q.back.y;

    // Les cases surélevées sont plus claires (comme dans Sprout Lands)
    const base = shade(colors.top, 0.09 * (h - 1));
    ctx.fillStyle = (c + r) % 2 === 0 ? base : shade(base, -0.035);
    ctx.fillRect(q.back.x, q.back.y, w, ht);

    // Ombres portées par les voisines plus hautes
    ctx.fillStyle = "rgba(40, 52, 30, 0.22)";
    const higher = (dc, dr) => isActive(grid, c + dc, r + dr) && grid.tiles[r + dr][c + dc].height > h;
    if (higher(-1, 0)) ctx.fillRect(q.back.x, q.back.y, cs * 0.14, ht);
    if (higher(1, 0)) ctx.fillRect(q.right.x - cs * 0.14, q.back.y, cs * 0.14, ht);
    if (higher(0, -1)) ctx.fillRect(q.back.x, q.back.y, w, ht * 0.12);

    // Reflet sur l'arête arrière
    ctx.fillStyle = colors.light;
    ctx.fillRect(q.back.x, q.back.y, w, Math.max(1, cs * 0.02));

    const decor = TileDecors[getTileType(tile.type).decor];
    if (decor) {
        ctx.save();
        decor(ctx, q, cs, seededRandom(tile.seed || (c * 13 + r * 7 + 1)), colors);
        ctx.restore();
    }

    ctx.strokeStyle = IslandColors.line;
    ctx.lineWidth = Math.max(1, cs * 0.012);
    ctx.globalAlpha = 0.35;
    ctx.strokeRect(q.back.x, q.back.y, w, ht);
    ctx.globalAlpha = 1;
}

/**
 * Remplit la face supérieure d'une case (surbrillances), légèrement en retrait
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {string} color : Couleur de remplissage
 * @param {number} [inset=0.1] : Retrait (0..0.5)
 */
export function fillTop(ctx, grid, tile, color, inset = 0.1) {
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    tracePolygon(ctx, [facePoint(q, inset, inset), facePoint(q, 1 - inset, inset), facePoint(q, 1 - inset, 1 - inset), facePoint(q, inset, 1 - inset)]);
    ctx.fillStyle = color;
    ctx.fill();
}

/**
 * Dessine les états dynamiques d'une case (attaque, déplacement possible, sélection)
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 */
function drawTileState(ctx, grid, tile) {
    const c = tile.col, r = tile.row;
    if (tile.isAttacked) {
        fillTop(ctx, grid, tile, ThemeColors.ATTACKED, 0.04);
    } else if (tile.isTargetable) {
        const pulse = 0.5 + Math.sin(Date.now() / 220) * 0.5;
        if (tile.isAimed) {
            ctx.globalAlpha = 0.55 + pulse * 0.25;
            fillTop(ctx, grid, tile, ThemeColors.ATTACKED, 0.06);
            ctx.globalAlpha = 1;
        }
        drawReticle(ctx, grid, tile, tile.isAimed ? 1 : 0.45 + pulse * 0.4);
    } else if (tile.isReachable) {
        ctx.globalAlpha = 0.65 + Math.sin(Date.now() / 260) * 0.2;
        fillTop(ctx, grid, tile, ThemeColors.REACHABLE, 0.12);
        ctx.globalAlpha = 1;
        const p = grid.getCellCenter(c, r, tile.height);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, grid.cellSize * 0.07, grid.cellSize * 0.04, 0, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(ThemeColors.OUTLINE, 0.5);
        ctx.fill();
    } else if (grid.selectedCol === c && (grid.selectedRow === -1 || grid.selectedRow === r)) {
        fillTop(ctx, grid, tile, ThemeColors.SELECTED, 0.06);
    }
}

/**
 * Réticule de visée : quatre coins sur la face supérieure d'une case attaquable
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {number} alpha : Opacité (pulsation)
 */
function drawReticle(ctx, grid, tile, alpha) {
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    const i = 0.14, len = 0.22;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ThemeColors.DANGER;
    ctx.lineWidth = Math.max(2, grid.cellSize * 0.03);
    ctx.lineCap = "round";
    ctx.beginPath();
    [[i, i, 1, 1], [1 - i, i, -1, 1], [1 - i, 1 - i, -1, -1], [i, 1 - i, 1, -1]].forEach(([s, t, ds, dt]) => {
        const a = facePoint(q, s + ds * len, t), o = facePoint(q, s, t), b = facePoint(q, s, t + dt * len);
        ctx.moveTo(a.x, a.y); ctx.lineTo(o.x, o.y); ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.restore();
}

/**
 * Halo coloré (couleur du propriétaire) derrière l'île et petits rochers flottants
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 */
function drawAura(ctx, grid) {
    const b = grid.getBounds();
    const cx = (b.left + b.right) / 2;
    const cy = (b.groundTop + b.ground) / 2;
    const rx = (b.right - b.left) * 0.66;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    g.addColorStop(0, withAlpha(grid.color, 0.26));
    g.addColorStop(1, withAlpha(grid.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rochers flottants sous l'île
    const rand = seededRandom(grid.cols * 7 + grid.rows * 3);
    const t = Date.now() / 900;
    const cs = grid.cellSize;
    for (let i = 0; i < 3; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = cx + side * (b.right - b.left) * (0.42 + rand() * 0.12);
        const y = b.bottom - cs * (0.2 + rand() * 0.3) + Math.sin(t + i * 2.1) * cs * 0.05;
        const s = cs * (0.08 + rand() * 0.06);
        ctx.fillStyle = IslandColors.rockDark;
        tracePolygon(ctx, [{ x: x - s, y }, { x: x + s, y }, { x: x + s * 0.5, y: y + s * 0.9 }, { x: x - s * 0.2, y: y + s * 1.4 }]);
        ctx.fill();
        ctx.fillStyle = shade(ThemeColors.get('--tile-grass-top', '#A4C263'), -0.05);
        ctx.fillRect(x - s, y - s * 0.45, s * 2, s * 0.5);
    }
}

/**
 * Petit drapeau aux couleurs du propriétaire, planté sur la première case de l'île
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case porteuse
 */
function drawFlag(ctx, grid, tile) {
    const cs = grid.cellSize;
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    const base = facePoint(q, 0.16, 0.3);
    const top = { x: base.x, y: base.y - cs * 0.42 };
    const wave = Math.sin(Date.now() / 300) * cs * 0.02;

    ctx.strokeStyle = ThemeColors.OUTLINE;
    ctx.lineWidth = Math.max(1.5, cs * 0.025);
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.quadraticCurveTo(top.x + cs * 0.12, top.y + wave, top.x + cs * 0.24, top.y + cs * 0.07 + wave);
    ctx.lineTo(top.x, top.y + cs * 0.14);
    ctx.closePath();
    ctx.fillStyle = grid.color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, cs * 0.015);
    ctx.stroke();
}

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
    const key = `${cs}|${scale}|${grid.layerVersion || 0}|${ThemeColors.version || 0}`;
    if (grid._layers && grid._layersKey === key) return grid._layers;

    const local = Object.create(grid);
    const pad = Math.ceil(cs * 0.08) + 2;
    grid._layers = grid.tiles.map((row, r) => {
        const tiles = row.filter(t => t.active);
        if (!tiles.length) return null;
        const maxH = Math.max(...tiles.map(t => t.height));
        const underside = tiles.some(t => isFrontEdge(grid, t)) ? ISLAND.BAND + Math.max(...tiles.map(t => t.depth)) : 0;

        // Bornes de la rangée en coordonnées locales
        const x = -pad, w = grid.cols * cs + pad * 2;
        const y = Math.floor(r * VIEW.ROW_RATIO * cs - maxH * VIEW.LEVEL_RATIO * cs) - pad;
        const h = Math.ceil((r + 1) * VIEW.ROW_RATIO * cs + underside * cs) + pad - y;

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(w * scale));
        canvas.height = Math.max(1, Math.ceil(h * scale));
        const lc = canvas.getContext("2d");
        lc.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        local.x = 0; local.y = 0;
        tiles.forEach(tile => {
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
    const layers = getRowLayers(grid, Math.ceil((Math.hypot(m.a, m.b) || 1) * 2) / 2);
    const flagTile = grid.tiles.flat().find(t => t.active);

    for (let r = 0; r < grid.rows; r++) {
        const layer = layers[r];
        if (layer) ctx.drawImage(layer.canvas, grid.x + layer.x, grid.y + layer.y, layer.w, layer.h);
        grid.tiles[r].forEach(tile => {
            if (!tile.active) return;
            drawTileState(ctx, grid, tile);
            if (tile === flagTile) drawFlag(ctx, grid, tile);
        });
        entities.forEach(e => {
            const row = Math.min(grid.rows - 1, Math.max(0, Math.ceil(e.visualRow - 0.01)));
            if (row === r) e.draw(ctx);
        });
    }
    ctx.restore();
}
