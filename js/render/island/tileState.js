// --- ÉTATS ANIMÉS D'UNE CASE ---
// Attaque, visée, déplacement possible, sélection : redessinés à chaque image.

import { GameConfig, ThemeColors } from '../../core/config.js';
import { tileCorners, tracePolygon } from '../projection.js';
import { withAlpha } from '../color.js';
import { facePoint } from './tileDecor.js';
import { formatHearts } from '../../core/hearts.js';
import { getChances, getDefenseLevel, getImpactDelay, getPlayerLevel, isWorn, WEAR } from '../../gameplay/accuracy.js';

/**
 * Remplit la face supérieure d'une case (surbrillances), légèrement en retrait
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {string} color : Couleur de remplissage
 * @param {number} [inset=0.1] : Retrait (0..0.5)
 */
function fillTop(ctx, grid, tile, color, inset = 0.1) {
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
export function drawTileState(ctx, grid, tile) {
    const c = tile.col, r = tile.row;
    const elevated = tile.height > 1 && tile.occupant && GameConfig.HEIGHT_ACCURACY;
    if (elevated && isWorn(tile.occupant, 1)) fillTop(ctx, grid, tile, "rgba(45, 28, 52, 0.5)", 0);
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
        ctx.globalAlpha = (grid.guarding ? 0.75 : 0.65) + Math.sin(Date.now() / 260) * (grid.guarding ? 0.1 : 0.2);
        // Parade choisie : cases bleues, pour ne pas la confondre avec un simple déplacement
        const color = grid.guarding ? ThemeColors.GUARD_DARK : ThemeColors.REACHABLE;
        fillTop(ctx, grid, tile, tile.damage > 0 ? ThemeColors.FALL : color, 0.12);
        if (grid.guarding) {
            ctx.strokeStyle = ThemeColors.GUARD_LIGHT;
            ctx.lineWidth = Math.max(1.5, grid.cellSize * 0.025);
            ctx.stroke();   // Contour tracé par fillTop
        }
        ctx.globalAlpha = 1;
        const p = grid.getCellCenter(c, r, tile.height);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, grid.cellSize * 0.07, grid.cellSize * 0.04, 0, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(ThemeColors.OUTLINE, 0.5);
        ctx.fill();
    } else if (grid.selectedCol === c && (grid.selectedRow === -1 || grid.selectedRow === r)) {
        fillTop(ctx, grid, tile, ThemeColors.SELECTED, 0.06);
    }
    if (tile.isThreatened && !tile.isAttacked) drawThreat(ctx, grid, tile);
    if (elevated) drawHeightArrows(ctx, grid, tile);
}

const GOLD = "#FFD84D", WORN = "#8A7480";

/**
 * Avantage de hauteur d'un joueur : une flèche dorée par tour où il peut encore rester protégé, grise ensuite
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case occupée
 */
function drawHeightArrows(ctx, grid, tile) {
    const q = tileCorners(grid, tile.col, tile.row, tile.height);
    const count = WEAR.TURNS - 1, left = count - tile.occupant.still;
    const width = grid.cellSize * 0.055;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
        const s = 0.5 + (i - (count - 1) / 2) * 0.26;
        const [a, b, c] = [facePoint(q, s - 0.09, 0.93), facePoint(q, s, 0.78), facePoint(q, s + 0.09, 0.93)];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineWidth = width * 1.9;
        ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
        ctx.stroke();
        ctx.lineWidth = width;
        ctx.strokeStyle = i < left ? GOLD : WORN;
        ctx.stroke();
    }
    ctx.restore();
}

/**
 * Case frappée au prochain tour : fond rouge léger et bord pointillé, visibles par-dessus les autres états
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 */
function drawThreat(ctx, grid, tile) {
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(Date.now() / 200) * 0.1;
    fillTop(ctx, grid, tile, ThemeColors.DANGER, 0.05);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ThemeColors.DANGER;
    ctx.lineWidth = Math.max(2, grid.cellSize * 0.04);
    ctx.setLineDash([grid.cellSize * 0.1, grid.cellSize * 0.07]);
    ctx.stroke();   // Contour tracé par fillTop
    ctx.restore();
}

/**
 * Chances de toucher et dégâts, à dessiner après toute l'île : une case haute ne doit pas masquer celle de derrière
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 */
export function drawDamageLabels(ctx, grid) {
    const pointed = grid.aim?.pointed;
    grid.tiles.forEach(row => row.forEach(tile => {
        if (!tile.active) return;
        if (tile === pointed || !tile.isAimed) return;   // Case pointée : tout est dans la bulle
        const chances = getRisk(grid, tile);
        if (chances) drawCellChances(ctx, grid, tile, chances);
        // Chute : la couleur de la case suffit, le chiffre n'apparaît qu'au survol
        if (isDamageShown(tile)) drawDamage(ctx, grid, tile, tile.damage);
    }));
    if (pointed) drawAimBubble(ctx, grid, pointed);
}

/** Dégâts à signaler : plus d'un cœur pour une attaque, toute chute pour un déplacement */
const isDamageShown = tile => (tile.isTargetable && tile.damage > 1) || (tile.isReachable && tile.damage > 0);

/**
 * Chances d'une attaque sur une case, seulement si elle peut rater ou perdre des dégâts
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case visée
 * @return {{full: number, half: number, miss: number}|null} Pourcentages (null = coup sûr, rien à afficher)
 */
function getRisk(grid, tile) {
    if (!grid.aim?.attacker || !tile.isTargetable) return null;
    // Case occupée : chances si l'adversaire y reste (la case peut ne plus le protéger)
    const level = tile.occupant ? getDefenseLevel(tile.occupant, getImpactDelay()) : tile.height;
    const chances = getChances(getPlayerLevel(grid.aim.attacker), level, grid.aim.ultimate);
    return chances.full < 100 ? chances : null;
}

/** Couleurs des chances, communes aux chiffres et à la barre */
const CHANCE = { full: "#C6E265", half: "#F5A34B", miss: "#B4505F" };

/** Chiffres des chances : tous les dégâts, puis moitié. Le raté se lit sur la barre */
const getChanceParts = ({ full, half }) => [
    { text: `${full}%`, color: CHANCE.full },
    ...(half > 0 ? [{ text: `½ ${half}%`, color: CHANCE.half }] : [])
];

/**
 * Chances d'une case visée mais pas pointée : la barre seule, les chiffres cacheraient le joueur
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {{full: number, half: number, miss: number}} chances : Pourcentages
 */
function drawCellChances(ctx, grid, tile, chances) {
    const p = facePoint(tileCorners(grid, tile.col, tile.row, tile.height), 0.05, 0.1);
    drawChanceBar(ctx, p.x, p.y, grid.cellSize * 0.9, Math.max(6, grid.cellSize * 0.08), chances);
}

/**
 * Barre des chances : tous les dégâts, moitié, raté. Seule la partie « tous les dégâts » est unie : les autres,
 * hachurées, se reconnaissent aussi sans les couleurs
 */
function drawChanceBar(ctx, x, y, width, height, chances) {
    ctx.save();
    ctx.fillStyle = ThemeColors.DAMAGE_OUTLINE;
    ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
    for (const key of ["full", "half", "miss"]) {
        const w = width * chances[key] / 100;
        ctx.fillStyle = CHANCE[key];
        ctx.fillRect(x, y, w, height);
        if (key !== "full" && w > 0) hatch(ctx, x, y, w, height);
        x += w;
    }
    ctx.restore();
}

/** Hachures foncées sur un rectangle */
function hatch(ctx, x, y, width, height) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.beginPath();
    for (let i = x - height; i < x + width; i += height * 0.9) {
        ctx.moveTo(i, y + height);
        ctx.lineTo(i + height, y);
    }
    ctx.lineWidth = Math.max(1.5, height * 0.3);
    ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
    ctx.stroke();
    ctx.restore();
}

/**
 * Bulle au-dessus de la case pointée (des chiffres posés dessus seraient cachés par le doigt, ou cacheraient le joueur) : chances et cœurs perdus
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case sous le doigt ou la souris
 */
function drawAimBubble(ctx, grid, tile) {
    const chances = getRisk(grid, tile);
    const parts = chances ? getChanceParts(chances) : [];
    if (isDamageShown(tile)) parts.push({ text: `−${formatHearts(tile.damage)}`, color: ThemeColors.DAMAGE });
    if (!parts.length) return;

    const size = Math.max(18, grid.cellSize * 0.22);
    const textWidth = measureParts(ctx, parts, size);
    const w = textWidth + size * 1.1, h = size * (chances ? 2.1 : 1.6);
    const top = facePoint(tileCorners(grid, tile.col, tile.row, tile.height), 0.5, 0);
    const y = top.y - h - size * 0.4;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(top.x - w / 2, y, w, h, size * 0.45);
    ctx.fillStyle = ThemeColors.DAMAGE_OUTLINE;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ThemeColors.DAMAGE;
    ctx.stroke();
    ctx.restore();
    drawParts(ctx, parts, top.x - textWidth / 2, y + size * 0.85, size);
    if (chances) drawChanceBar(ctx, top.x - textWidth / 2, y + size * 1.5, textWidth, size * 0.3, chances);
}

const PART_GAP = 0.35;   // Espace entre deux morceaux de texte (en tailles de police)

/** Largeur de plusieurs morceaux de texte côte à côte */
function measureParts(ctx, parts, size) {
    ctx.save();
    ctx.font = labelFont(size);
    const width = parts.reduce((sum, { text }) => sum + ctx.measureText(text).width, 0) + (parts.length - 1) * size * PART_GAP;
    ctx.restore();
    return width;
}

/** Écrit des morceaux de texte de couleurs différentes côte à côte */
function drawParts(ctx, parts, x, y, size) {
    parts.forEach(part => {
        drawLabel(ctx, part.text, { x, y }, size, "left", part.color);
        x += measureParts(ctx, [part], size) + size * PART_GAP;
    });
}

/**
 * Dégâts sur une case (attaque visée à partir de 2, ou chute), en bas à droite
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Grid} grid : Grille
 * @param {Tile} tile : Case
 * @param {number} damage : Cœurs perdus
 */
function drawDamage(ctx, grid, tile, damage) {
    const label = `−${formatHearts(damage)}`;
    const p = facePoint(tileCorners(grid, tile.col, tile.row, tile.height), 0.94, 0.74);
    drawLabel(ctx, label, p, Math.max(16, grid.cellSize * 0.28), "right");
}

const labelFont = size => `700 ${size}px 'Fredoka', 'Pixelify Sans', sans-serif`;

/**
 * Texte clair à contour foncé, lisible sur toutes les cases
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {string} label : Texte
 * @param {{x: number, y: number}} p : Position
 * @param {number} size : Taille en pixels
 * @param {string} align : Alignement horizontal ("left" ou "right")
 * @param {string} [color] : Couleur du texte
 */
function drawLabel(ctx, label, p, size, align, color = ThemeColors.DAMAGE) {
    ctx.save();
    ctx.font = labelFont(size);
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.min(6, size * 0.25);
    ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
    ctx.fillStyle = color;
    ctx.strokeText(label, p.x, p.y);
    ctx.fillText(label, p.x, p.y);
    ctx.restore();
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
