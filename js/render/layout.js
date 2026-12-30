// --- MISE EN PAGE DES DEUX ÎLES À L'ÉCRAN ---
// Calcul pur (sans accès au DOM) : le Renderer mesure le HUD (voir hudSpace.js) et transmet
// l'espace libre. Deux dispositions :
//  - "stack" : adversaire en haut, joueur en bas (téléphone en portrait)
//  - "side"  : joueur à gauche, adversaire à droite (tout écran en paysage, quelle que soit la taille de la carte)

import { METRONOME_THICKNESS } from './metronome.js';

/** Réglages de la mise en page (en pixels CSS, sauf mention contraire) */
export const LAYOUT = {
    MARGIN: 10,            // Marge minimale avec les bords de l'écran
    SPACING: 10,           // Espace entre une île et un élément du HUD
    METRONOME_ROCK: 0.48,  // Épaisseur du métronome couché (en cases) : il tient sur la roche de l'île adverse, sans place réservée
    METRONOME_MARGIN: 16,  // Espace autour du métronome debout, entre les îles côte à côte
    SINK: 0.5,             // Roche cachée derrière la barre d'actions quand la hauteur manque (en cases, petits écrans)
    SMALL_WIDTH: 900,      // Largeur sous laquelle la barre d'actions couvre presque tout l'écran
    STACK_OVERLAP: 0.45,   // Chevauchement (en cases) entre la pointe rocheuse adverse et l'espace au-dessus de l'île du joueur
    QUEUE_RATIO: 0.2,      // Largeur de la file BPM par colonne (en cases, voir render/queue.js : cellSize / 5)
    QUEUE_PAD: 0.35,       // Espace entre la file BPM et l'île (en cases)
    QUEUE_COLUMN_MIN: 84,  // Hauteur minimale d'une file rangée dans la colonne des panneaux de vie (sinon : à gauche de l'île)
    MIN_CELL: 12,
    MAX_CELL: 170,
    MY_SCALE: 1,           // Échelle de l'île du joueur
    OPP_SCALE: 1           // Échelle de l'île adverse
};

const clampCell = cs => Math.max(LAYOUT.MIN_CELL, Math.min(cs, LAYOUT.MAX_CELL));

/**
 * Largeur (en cases) réservée à gauche d'une île pour la file d'attente BPM
 * @param {number} cols : Nombre de colonnes de l'île
 * @param {number} queueSize : Taille de la file (0 = pas de file)
 * @return {number} Largeur en cases
 */
export function queueUnits(cols, queueSize) {
    return queueSize > 0 ? cols * LAYOUT.QUEUE_RATIO + LAYOUT.QUEUE_PAD : 0;
}

/**
 * Calcule la disposition des deux îles
 * @param {Object} p : Paramètres
 * @param {number} p.width : Largeur de l'écran
 * @param {number} p.height : Hauteur de l'écran
 * @param {{left: number, right: number, up: number, down: number}} p.mine : Encombrement de l'île du joueur (Grid.getExtentUnits)
 * @param {{left: number, right: number, up: number, down: number}} p.opponent : Encombrement de l'île adverse
 * @param {number} p.cols : Nombre de colonnes max des deux îles (pour la file BPM)
 * @param {{top: number, bottom: number, right: number, column: {x: number, top: number, bottom: number}|null}} p.hud : Espace
 *        pris par le HUD (top = première ligne libre, bottom = dernière ligne libre, right = largeur réservée à droite
 *        aux panneaux de vie, column = place libre entre ces deux panneaux)
 * @param {{bpm: boolean, queueSize: number}} p.options : Mode BPM (métronome) et taille de la file d'attente
 * @return {{mode: string, metronomeScale: number, mine: Object, opponent: Object}} Pour chaque île : { x, y, cellSize, queueSpot }
 *         (queueSpot = place de la file dans la colonne des panneaux de vie, null = à gauche de l'île)
 */
export function computeLayout({ width: W, height: H, mine: em, opponent: eo, cols, hud, options }) {
    const build = W > H ? sideLayout : stackLayout;
    return build(W, H, em, eo, cols, hud, options).place();
}

/**
 * Disposition empilée : adversaire en haut, joueur en bas, collé au-dessus de la barre d'actions
 */
function stackLayout(W, H, em, eo, cols, hud, { bpm, queueSize }) {
    const { MY_SCALE, OPP_SCALE, MARGIN } = LAYOUT;
    // File BPM : entre les deux panneaux de vie si la place suffit, les îles gardent alors toute la largeur
    const spotHeight = hud.column ? (hud.column.bottom - hud.column.top) / 2 - LAYOUT.SPACING : 0;
    const inColumn = queueSize > 0 && spotHeight >= Math.min(LAYOUT.QUEUE_COLUMN_MIN, queueSize * 44);
    const q = inColumn ? 0 : queueUnits(cols, queueSize);
    const overlap = LAYOUT.STACK_OVERLAP;
    const sink = W < LAYOUT.SMALL_WIDTH ? LAYOUT.SINK : 0;
    const availW = W - MARGIN * 2 - hud.right;
    const availH = hud.bottom - hud.top;

    const widthUnits = Math.max((em.left + em.right) * MY_SCALE, (eo.left + eo.right) * OPP_SCALE) + q;
    const heightUnits = (em.up + em.down) * MY_SCALE + (eo.up + eo.down) * OPP_SCALE - overlap;
    const base = clampCell(Math.min(availW / widthUnits, availH / (heightUnits - sink)));

    /** Centre l'île, sans passer sous les panneaux de vie à droite ni sur la file à gauche */
    const placeX = (e, cs) => {
        const islandW = (e.left + e.right) * cs;
        const maxLeft = W - MARGIN - hud.right - islandW;
        const left = Math.max(MARGIN + q * cs, Math.min((W - islandW) / 2, maxLeft));
        return Math.round(left + e.left * cs);
    };
    /** Place d'une file dans la colonne : l'adversaire sous son panneau, le joueur au-dessus du sien */
    const spot = alignBottom => inColumn ? {
        x: hud.column.x,
        y: alignBottom ? hud.column.bottom : hud.column.top,
        height: spotHeight,
        alignBottom
    } : null;

    return {
        base,
        place() {
            const csM = base * MY_SCALE, csO = base * OPP_SCALE;
            // Hauteur insuffisante : la pointe rocheuse passe derrière la barre d'actions
            const hidden = Math.max(0, Math.min(heightUnits * base - availH, sink * base));
            const myY = Math.round(hud.bottom + hidden - em.down * csM);
            // Île adverse : en haut, mais rapprochée du joueur si l'écran est très haut
            const idealY = hud.top + eo.up * csO;
            const maxY = myY - em.up * csM - eo.down * csO + overlap * Math.min(csM, csO);
            const oppY = Math.round(Math.min(Math.max(idealY, (idealY + maxY) / 2), maxY));
            return {
                mode: "stack",
                metronomeScale: Math.max(0.6, Math.min(csO * LAYOUT.METRONOME_ROCK / METRONOME_THICKNESS, 1.3)),
                mine: { cellSize: csM, x: placeX(em, csM), y: myY, queueSpot: spot(true) },
                opponent: { cellSize: csO, x: placeX(eo, csO), y: oppY, queueSpot: spot(false) }
            };
        }
    };
}

/**
 * Disposition côte à côte : joueur à gauche, adversaire à droite (la droite reste libre pour les panneaux de vie)
 */
function sideLayout(W, H, em, eo, cols, hud, { bpm, queueSize }) {
    const { MY_SCALE, OPP_SCALE, MARGIN, SPACING } = LAYOUT;
    const q = queueUnits(cols, queueSize);
    const metronomeScale = Math.max(0.6, Math.min(H / 600, 1));
    const gapH = bpm ? METRONOME_THICKNESS * metronomeScale + LAYOUT.METRONOME_MARGIN : SPACING * 2;
    const availW = W - MARGIN * 2 - hud.right - gapH;
    const availH = hud.bottom - hud.top;
    const sink = W < LAYOUT.SMALL_WIDTH ? LAYOUT.SINK : 0;
    const wUnitsM = em.left + em.right + q, wUnitsO = eo.left + eo.right + q;

    const base = clampCell(Math.min(
        availW / (wUnitsM * MY_SCALE + wUnitsO * OPP_SCALE),
        availH / (Math.max((em.up + em.down) * MY_SCALE, (eo.up + eo.down) * OPP_SCALE) - sink)
    ));

    return {
        base,
        place() {
            const csM = base * MY_SCALE, csO = base * OPP_SCALE;
            const wM = wUnitsM * csM, wO = wUnitsO * csO;
            // Espace restant réparti en trois (bord gauche, entre les îles, bord droit) : petites cartes bien séparées
            const extra = Math.max(0, availW - (wM + wO)) / 3;
            const x0 = MARGIN + extra;
            // Chaque île centrée verticalement dans l'espace disponible
            const centerY = (e, cs) => Math.round(hud.top + Math.max(0, availH - (e.up + e.down) * cs) / 2 + e.up * cs);
            return {
                mode: "side",
                metronomeScale,
                mine: { cellSize: csM, x: Math.round(x0 + (q + em.left) * csM), y: centerY(em, csM), queueSpot: null },
                opponent: { cellSize: csO, x: Math.round(x0 + wM + gapH + extra + (q + eo.left) * csO), y: centerY(eo, csO), queueSpot: null }
            };
        }
    };
}
