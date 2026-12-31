// Liste de tout les attaques spéciaux
// Propriétés facultatives d'une attaque :
//  - damage : dégâts sur chaque case touchée (1 par défaut)
//  - turns  : nombre de tours d'affilée où elle frappe (1 par défaut)
//  - fusion : dans l'ultime, modifie l'autre attaque au lieu de s'y ajouter (voir fuse)
const singleCell = (col, row) => [{ col, row }];

export const SpecialAttacks = {
    col: {
        id: "col",
        name: "Colonne",
        /**
         * Retourne toutes les cases de la colonne ciblée
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            for (let r = 0; r < gridRows; r++) {
                targets.push({ col: col, row: r });
            }
            return targets;
        }
    },
    row: {
        id: "row",
        name: "Ligne",
        /**
         * Retourne toutes les cases de la ligne ciblée
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            for (let c = 0; c < gridCols; c++) {
                targets.push({ col: c, row: row });
            }
            return targets;
        }
    },
    diag1: {
        id: "diag1",
        name: "Diagonale 1",
        /**
         * Retourne toutes les cases de la diagonale ciblés. Forme de la diagonal "\"
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            let r = row; let c = col;
            for (let i = 0; i < gridCols; i++) {
                targets.push({ col: c, row: r });
                r++;
                c++;
            }
            return targets;
        }
    },
    diag2: {
        id: "diag2",
        name: "Diagonale 2",
        /**
         * Retourne toutes les cases de la diagonale ciblés. Forme de la diagonal "/"
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            let r = row; let c = col;
            for (let i = 0; i < gridCols; i++) {
                targets.push({ col: c, row: r });
                r++;
                c--;
            }
            return targets;
        }
    },
    // Attaques sur une seule case (les deux Triple ne diffèrent que dans l'ultime)
    triple: { id: "triple", name: "Triple (fusion)", turns: 3, fusion: true, getTargets: singleCell },
    triple_solo: { id: "triple_solo", name: "Triple (simple)", turns: 3, getTargets: singleCell },
    heavy: { id: "heavy", name: "Puissante", damage: 2, fusion: true, getTargets: singleCell }
};

const isAttackId = id => typeof id === "string" && Object.hasOwn(SpecialAttacks, id);

/**
 * Valide les deux attaques spéciales d'un joueur (profil sauvegardé ou message réseau) : connues et différentes
 * @param {Array<string>} [ids] : Identifiants choisis
 * @return {[string, string]} Attaques des boutons Spécial 1 et Spécial 2
 */
export function normalizeAttacks(ids) {
    const [a, b] = Array.isArray(ids) ? ids : [];
    const first = isAttackId(a) ? a : "col";
    const second = isAttackId(b) && b !== first ? b : ["row", "col"].find(id => id !== first);
    return [first, second];
}

/**
 * Construit l'attaque correspondant à un bouton d'action
 * @param {string} action : "attaque_normale", "attaque_special", "attaque_special2" ou "attaque_ultime"
 * @param {[string, string]} specials : Attaques spéciales du joueur
 * @param {number} col : Colonne ciblée
 * @param {number} row : Ligne ciblée
 * @return {Object} Attaque { type, id ou ids, col, row }
 */
export function buildAttack(action, specials, col, row) {
    if (action === "attaque_special") return { type: "attaque_special", id: specials[0], col, row };
    if (action === "attaque_special2") return { type: "attaque_special", id: specials[1], col, row };
    if (action === "attaque_ultime") return { type: "attaque_ultime", ids: [...specials], col, row };
    return { type: "attaque_normale", col, row };
}

/**
 * Fusionne deux attaques de l'ultime : les dégâts les plus élevés valent pour toutes les cases touchées.
 * Si c'est une fusion sur plusieurs tours (Triple), la case visée est frappée à chacun de ces tours et la zone
 * est parcourue en même temps, une case par tour à partir de la case visée. La zone est toujours parcourue
 * en entier : sur une grande grille, le parcours continue après les frappes sur la case visée.
 * Les deux Triple ensemble : leurs durées s'additionnent, la case visée est frappée 6 tours d'affilée.
 * @param {Array<Object>} specials : Les deux attaques (registre SpecialAttacks)
 * @param {Array<{col: number, row: number}>} cells : Cases touchées par les deux attaques
 * @param {{col: number, row: number}} center : Case visée
 * @return {{steps: Array<Array<{col: number, row: number}>>, damage: number}} Frappe
 */
function fuse(specials, cells, center) {
    const damage = Math.max(...specials.map(s => s.damage || 1));
    if (specials.every(s => s.turns > 1)) {
        return { steps: Array(specials.reduce((sum, s) => sum + s.turns, 0)).fill([center]), damage };
    }

    const turns = Math.max(...specials.map(s => s.turns || 1));
    if (!specials.some(s => s.fusion && s.turns > 1)) return { steps: Array(turns).fill(cells), damage };

    const start = cells.findIndex(t => t.col === center.col && t.row === center.row);
    const path = [...cells.slice(start), ...cells.slice(0, start)];
    const steps = Array.from({ length: Math.max(turns, path.length) }, (_, i) => {
        const step = i < turns ? [center] : [];
        if (i > 0 && path[i]) step.push(path[i]);   // path[0] est la case visée
        return step;
    });
    return { steps, damage };
}

/**
 * Décompose une attaque en frappes, cases ramenées dans la grille (une zone qui déborde reprend de l'autre côté).
 * Ultime : si une des attaques est une fusion, elles n'en font plus qu'une (voir fuse) ;
 * sinon les deux attaques partent ensemble et leurs dégâts s'additionnent sur les cases communes.
 * @param {{type: string, id?: string, ids?: string[], col: number, row: number}|null} attack : Attaque (une feinte ne frappe rien)
 * @param {number} cols : Nombre de colonnes de la grille ciblée
 * @param {number} rows : Nombre de lignes de la grille ciblée
 * @return {Array<{steps: Array<Array<{col: number, row: number}>>, damage: number}>} Frappes (steps = cases touchées à chaque tour)
 */
export function getAttackStrikes(attack, cols, rows) {
    if (!attack || attack.feint) return [];
    const wrap = (v, n) => ((v % n) + n) % n;
    const zone = targets => {
        const cells = [];
        targets.forEach(t => {
            const col = wrap(t.col, cols), row = wrap(t.row, rows);
            if (!cells.some(cell => cell.col === col && cell.row === row)) cells.push({ col, row });
        });
        return cells;
    };
    const center = singleCell(attack.col, attack.row);
    if (attack.type === "attaque_normale") return [{ steps: [zone(center)], damage: 1 }];

    // Les identifiants peuvent venir du réseau : seules les attaques du registre comptent
    const ids = attack.type === "attaque_ultime" ? attack.ids : [attack.id];
    const specials = ids.slice(0, 2).filter(isAttackId).map(id => SpecialAttacks[id]);
    const targetsOf = s => s.getTargets(attack.col, attack.row, cols, rows);
    if (specials.length < 2 || !specials.some(s => s.fusion)) {
        return specials.map(s => ({ steps: Array(s.turns || 1).fill(zone(targetsOf(s))), damage: s.damage || 1 }));
    }
    // La zone d'abord : le parcours ne dépend pas du bouton (Spécial 1 ou 2) qui porte la fusion
    const zoneFirst = [...specials].sort((x, y) => Number(!!x.fusion) - Number(!!y.fusion));
    return [fuse(specials, zone(zoneFirst.flatMap(targetsOf)), zone(center)[0])];
}

// Dégâts par case pendant un calcul, en mémoire brute (voir js/core/cellMap.js). Les cases sont déjà ramenées dans la grille.
const MAX_COLS = 64;
const damageAt = new Float32Array(MAX_COLS * MAX_COLS);
const cellPtr = ({ col, row }) => row * MAX_COLS + col;

/**
 * Joue un tour de frappes : les dégâts de toutes les frappes s'additionnent sur chaque case
 * @param {Array<Object>} strikes : Frappes en cours (voir getAttackStrikes)
 * @return {{hits: Array<{col: number, row: number, damage: number}>, next: Array<Object>}}
 *         Cases touchées ce tour, et frappes qui continuent au tour suivant
 */
export function resolveStrikes(strikes) {
    const hits = [];
    strikes.forEach(({ steps, damage }) => steps[0].forEach(cell => {
        const ptr = cellPtr(cell);
        if (!damageAt[ptr]) hits.push({ col: cell.col, row: cell.row, damage: 0 });
        damageAt[ptr] += damage;
    }));
    hits.forEach(hit => {
        const ptr = cellPtr(hit);
        hit.damage = damageAt[ptr];
        damageAt[ptr] = 0;   // Mémoire rendue propre pour le calcul suivant
    });
    const next = strikes.filter(s => s.steps.length > 1).map(s => ({ ...s, steps: s.steps.slice(1) }));
    return { hits, next };
}

/**
 * Cases touchées par une attaque, tous tours confondus (file BPM, visée)
 * @param {Object|null} attack : Attaque
 * @param {number} cols : Nombre de colonnes de la grille ciblée
 * @param {number} rows : Nombre de lignes de la grille ciblée
 * @return {Array<{col: number, row: number, damage: number}>} Cases touchées, avec les dégâts du tour le plus fort
 */
export function getAttackCells(attack, cols, rows) {
    const cells = [];
    let strikes = getAttackStrikes(attack, cols, rows);
    while (strikes.length) {
        const { hits, next } = resolveStrikes(strikes);
        hits.forEach(hit => {
            const known = cells.find(cell => cell.col === hit.col && cell.row === hit.row);
            if (!known) cells.push(hit);
            else if (known.damage < hit.damage) known.damage = hit.damage;
        });
        strikes = next;
    }
    return cells;
}
