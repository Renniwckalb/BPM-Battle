// --- MISE EN PAGE DES DEUX ÎLES À L'ÉCRAN ---
// Calcul pur (sans accès au DOM) : le Renderer mesure le HUD (voir hudSpace.js) et transmet
// l'espace libre. Deux dispositions :
//  - "stack" : adversaire en haut, joueur en bas (téléphone en portrait)
//  - "side"  : joueur à gauche, adversaire à droite (tout écran en paysage, quelle que soit la taille de la carte)

import { METRONOME_THICKNESS, METRONOME_HEIGHT } from './metronome.js';

/** Réglages de la mise en page (en pixels CSS, sauf mention contraire) */
export const LAYOUT = {
    MARGIN: 10,            // Marge minimale avec les bords de l'écran
    SPACING: 10,           // Espace entre une île et un élément du HUD
    METRONOME_GAP_V: METRONOME_HEIGHT + 12,     // Hauteur réservée entre les îles empilées pour le métronome couché (mode BPM)
    METRONOME_GAP_H: METRONOME_THICKNESS + 16,  // Largeur réservée entre les îles côte à côte pour le métronome debout
    STACK_OVERLAP: 0.45,   // Chevauchement (en cases) entre la pointe rocheuse adverse et l'espace au-dessus de l'île du joueur
    QUEUE_RATIO: 0.2,      // Largeur de la file BPM par colonne (en cases, voir render/queue.js : cellSize / 5)
    QUEUE_PAD: 0.35,       // Espace entre la file BPM et l'île (en cases)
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
 * @param {{top: number, bottom: number, right: number}} p.hud : Espace pris par le HUD (top = première ligne libre,
 *        bottom = dernière ligne libre, right = largeur réservée à droite aux panneaux de vie)
 * @param {{bpm: boolean, queueSize: number}} p.options : Mode BPM (métronome) et taille de la file d'attente
 * @return {{mode: string, mine: {x: number, y: number, cellSize: number}, opponent: {x: number, y: number, cellSize: number}}}
 */
export function computeLayout({ width: W, height: H, mine: em, opponent: eo, cols, hud, options }) {
    const build = W > H ? sideLayout : stackLayout;
    return build(W, em, eo, cols, hud, options).place();
}

/**
 * Disposition empilée : adversaire en haut, joueur en bas, collé au-dessus de la barre d'actions
 */
function stackLayout(W, em, eo, cols, hud, { bpm, queueSize }) {
    const { MY_SCALE, OPP_SCALE, MARGIN } = LAYOUT;
    const q = queueUnits(cols, queueSize);
    // Le métronome (mode BPM) se place entre les deux îles ; sinon elles s'emboîtent légèrement
    const gapV = bpm ? LAYOUT.SPACING + LAYOUT.METRONOME_GAP_V : 0;
    const overlap = bpm ? 0 : LAYOUT.STACK_OVERLAP;
    const availW = W - MARGIN * 2 - hud.right;
    const availH = hud.bottom - hud.top - gapV;

    const widthUnits = Math.max((em.left + em.right) * MY_SCALE, (eo.left + eo.right) * OPP_SCALE) + q;
    const heightUnits = (em.up + em.down) * MY_SCALE + (eo.up + eo.down) * OPP_SCALE - overlap;
    const base = clampCell(Math.min(availW / widthUnits, availH / heightUnits));

    /** Centre horizontalement (île + file), sans passer sous les panneaux de vie à droite */
    const placeX = (e, cs) => {
        const contentW = (e.left + e.right + q) * cs;
        const maxLeft = W - MARGIN - hud.right - contentW;
        const left = Math.max(MARGIN, Math.min((W - contentW) / 2, maxLeft));
        return Math.round(left + (q + e.left) * cs);
    };

    return {
        base,
        place() {
            const csM = base * MY_SCALE, csO = base * OPP_SCALE;
            const myY = Math.round(hud.bottom - em.down * csM);
            // Île adverse : en haut, mais rapprochée du joueur si l'écran est très haut
            const idealY = hud.top + eo.up * csO;
            const maxY = myY - em.up * csM - gapV - eo.down * csO + overlap * Math.min(csM, csO);
            const oppY = Math.round(Math.min(Math.max(idealY, (idealY + maxY) / 2), maxY));
            return {
                mode: "stack",
                mine: { cellSize: csM, x: placeX(em, csM), y: myY },
                opponent: { cellSize: csO, x: placeX(eo, csO), y: oppY }
            };
        }
    };
}

/**
 * Disposition côte à côte : joueur à gauche, adversaire à droite (la droite reste libre pour les panneaux de vie)
 */
function sideLayout(W, em, eo, cols, hud, { bpm, queueSize }) {
    const { MY_SCALE, OPP_SCALE, MARGIN, SPACING } = LAYOUT;
    const q = queueUnits(cols, queueSize);
    const gapH = SPACING * 2 + (bpm ? LAYOUT.METRONOME_GAP_H : 0);
    const availW = W - MARGIN * 2 - hud.right - gapH;
    const availH = hud.bottom - hud.top;
    const wUnitsM = em.left + em.right + q, wUnitsO = eo.left + eo.right + q;

    const base = clampCell(Math.min(
        availW / (wUnitsM * MY_SCALE + wUnitsO * OPP_SCALE),
        availH / Math.max((em.up + em.down) * MY_SCALE, (eo.up + eo.down) * OPP_SCALE)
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
            const centerY = (e, cs) => Math.round(hud.top + (availH - (e.up + e.down) * cs) / 2 + e.up * cs);
            return {
                mode: "side",
                mine: { cellSize: csM, x: Math.round(x0 + (q + em.left) * csM), y: centerY(em, csM) },
                opponent: { cellSize: csO, x: Math.round(x0 + wM + gapH + extra + (q + eo.left) * csO), y: centerY(eo, csO) }
            };
        }
    };
}
