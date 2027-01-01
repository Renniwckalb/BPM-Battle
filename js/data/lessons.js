// --- LEÇONS DU TUTORIEL ---
// Une leçon par mécanique. Le déroulement est géré par js/gameplay/tutorial.js : ici, seulement le contenu.
// Ajouter une leçon = une entrée ici + ses textes dans js/data/lang/ :
//   tut_<leçon>_title / _desc (menu), tut_<leçon>_end (bilan), et par étape tut_<leçon>_<étape>
//   (+ _aim : texte une fois l'action choisie, _fail : texte après une erreur ; facultatifs).
//
// Leçon : { id, rules (préréglage), map, specials?, parries? (parades disponibles, 0 par défaut), practice: { rules, map }, steps }
// Étape :
//   id       : identifiant (voir les textes)
//   info     : simple message, un appui passe à la suite
//   actions  : boutons utilisables. Le premier est mis en avant, sauf si suggest(engine) en choisit un autre
//   setup    : prépare la situation (énergie, positions...) au début de l'étape et après un échec
//   accept   : faux = action refusée sans jouer le tour (par défaut : une attaque doit toucher l'adversaire)
//   opponent : action de l'adversaire pendant ce tour (par défaut : aucune)
//   done     : vrai = étape réussie (par défaut : dès qu'une action est jouée)
//   failed   : vrai = étape à recommencer
//   marks    : cases à montrer du doigt une fois l'action choisie (par défaut : l'adversaire pour une attaque)
//   feint    : mode BPM, une attaque choisie sans viser de case part en feinte au BOOM (ailleurs, elle est ignorée)
//   free     : le joueur se débrouille, la consigne ne change pas quand il choisit une action
//   focus / frame / hud : caméra, cadre sur le terrain, panneau mis en avant (voir js/render/tutorialOverlay.js)

import { GamePresets } from './presets.js';
import { getAttackCells } from './attacks.js';
import { SpecialRules } from '../gameplay/rules.js';

const ALL_ATTACKS = ["attaque_normale", "attaque_special", "attaque_special2", "attaque_ultime"];

/** Case d'un joueur */
const cellOf = player => ({ col: player.col, row: player.row });
/** Ultime (colonne + ligne) qui vise la case d'un joueur */
const ultimateOn = player => ({ type: "attaque_ultime", ids: ["col", "row"], ...cellOf(player) });
const isCell = (a, col, row) => a.col === col && a.row === row;
const canReach = (engine, col, row) => SpecialRules.canMove(engine.p1, col, row);
const isSafeMove = (engine, { col, row }) => {
    const reachable = SpecialRules.getReachableCells(engine.p1);
    return reachable.has(col, row) && reachable.getDamage(col, row) === 0;
};

/**
 * Dégâts qu'une attaque du joueur ferait à l'adversaire s'il ne bouge pas
 * @param {GameEngine} engine : Moteur de jeu
 * @param {Object} attack : Attaque
 * @return {number} Dégâts (0 = manqué)
 */
export function getDamageOnOpponent({ p2, gridPlayer2: g }, attack) {
    return getAttackCells(attack, g.cols, g.rows).find(c => isCell(c, p2.col, p2.row))?.damage || 0;
}

/** Combat final d'une leçon : l'adversaire change de case quand le joueur recharge, pour l'obliger à viser */
const finalFight = {
    free: true,
    accept: () => true,
    opponent: ({ p2 }, action) => {
        if (action.type !== "recharge") return null;
        const cells = SpecialRules.getReachableCells(p2).toArray();
        const { col, row } = cells[Math.floor(Math.random() * cells.length)];
        return { type: "mouvement", col, row };
    },
    done: ({ p2 }) => p2.hp <= 0
};

const relief = { ...GamePresets.classique, LIMITED_MOVE_RANGE: true, FALL_DAMAGE: true, HEIGHT_ACCURACY: true };

export const LESSONS = [
    // Se déplacer, recharger, attaquer, esquiver
    {
        id: "basics",
        rules: GamePresets.classique,
        map: "classicLayout",
        practice: { rules: GamePresets.classique, map: "classicLayout" },
        steps: [
            { id: "me", info: true, focus: "avatar", frame: "avatar" },
            { id: "foe", info: true, focus: "oppAvatar", frame: "oppAvatar", hud: "hearts" },
            { id: "move", actions: ["mouvement"] },
            { id: "charge", actions: ["recharge"], hud: "energy" },
            { id: "attack", actions: ["attaque_normale"], hud: "energy", setup: e => { e.p1.energy = 1; } },
            {
                id: "dodge", actions: ["mouvement"],
                setup: e => e.gridPlayer1.markThreats([cellOf(e.p1)]),
                // Appelé avant la résolution du tour : l'attaque part sur la case que le joueur quitte
                opponent: e => ({ type: "attaque_normale", ...cellOf(e.p1) })
            },
            {
                ...finalFight, id: "finish", actions: ["mouvement", "attaque_normale", "recharge"],
                suggest: e => (e.p1.energy >= 1 ? "attaque_normale" : "recharge")
            }
        ]
    },

    // Attaques spéciales, ultime, attaques sur plusieurs tours
    {
        id: "specials",
        rules: GamePresets.classique,
        map: "classicLayout",
        specials: ["col", "row"],
        practice: { rules: GamePresets.classique, map: "classicLayout" },
        steps: [
            { id: "col", actions: ["attaque_special"], hud: "energy", setup: e => { e.p1.energy = 3; e.p2.placeAt(2, 1); } },
            { id: "row", actions: ["attaque_special2"], hud: "energy", setup: e => { e.p1.energy = 3; e.p2.placeAt(0, 2); } },
            {
                id: "ultimate", actions: ["attaque_ultime"], hud: "energy",
                setup: e => { e.p1.energy = 6; e.p2.hp = 3; e.p2.placeAt(1, 1); },
                accept: (e, action) => getDamageOnOpponent(e, action) >= 2
            },
            {
                id: "threat", actions: ["mouvement"],
                setup: e => {
                    const cell = cellOf(e.p1);
                    e.p2Strikes = [{ steps: [[cell], [cell]], damage: 1 }];   // Fin d'une attaque Triple
                    e.gridPlayer1.markThreats([cell]);
                }
            },
            {
                ...finalFight, id: "finish", actions: [...ALL_ATTACKS, "mouvement", "recharge"], hud: "energy",
                setup: e => { e.p1.energy = 7; e.p2.hp = 3; },
                suggest: e => (e.p1.energy >= 6 && e.p2.hp >= 2 ? "attaque_ultime" : e.p1.energy >= 1 ? "attaque_normale" : "recharge")
            }
        ]
    },

    // Parade : sur place, en se déplaçant, et sa limite
    {
        id: "parry",
        rules: GamePresets.classique,
        map: "classicLayout",
        parries: 3,
        practice: { rules: { ...GamePresets.classique, PARRIES: 3 }, map: "classicLayout" },
        steps: [
            {
                id: "block", actions: ["parade"],
                setup: e => e.gridPlayer1.markThreats([cellOf(e.p1)]),
                accept: (e, a) => a.type === "parade" && a.col === undefined,
                marks: e => [cellOf(e.p1)],
                opponent: e => ({ type: "attaque_normale", ...cellOf(e.p1) })
            },
            { id: "cost", info: true, hud: "parries" },
            {
                id: "move", actions: ["parade"],
                setup: e => e.p1.placeAt(1, 1),
                accept: (e, a) => a.type === "parade" && isCell(a, 2, 1),
                marks: () => [{ col: 2, row: 1 }],
                // Il a deviné la case d'arrivée
                opponent: () => ({ type: "attaque_normale", col: 2, row: 1 })
            },
            {
                id: "ultimate", actions: ["mouvement"],
                setup: e => e.gridPlayer1.markThreats(getAttackCells(ultimateOn(e.p1), e.gridPlayer1.cols, e.gridPlayer1.rows)),
                accept: (e, a) => a.col !== e.p1.col && a.row !== e.p1.row,
                marks: e => SpecialRules.getReachableCells(e.p1).toArray().filter(c => c.col !== e.p1.col && c.row !== e.p1.row),
                opponent: e => ultimateOn(e.p1)
            }
        ]
    },

    // Déplacements sur plusieurs niveaux
    {
        id: "relief",
        rules: relief,
        map: "stairsLayout",
        practice: { rules: relief, map: "stairsLayout" },
        steps: [
            {
                id: "walk", actions: ["mouvement"],
                setup: e => { e.p1.placeAt(1, 2); e.p1.moveRange = 1; },
                accept: (e, a) => isCell(a, 1, 1),
                marks: () => [{ col: 1, row: 1 }]
            },
            { id: "wait", actions: ["recharge"] },
            {
                id: "climb", actions: ["mouvement"],
                accept: (e, a) => isCell(a, 1, 0),
                marks: () => [{ col: 1, row: 0 }]
            },
            {
                id: "summit", actions: ["mouvement", "recharge"],
                accept: (e, a) => a.type === "recharge" || isCell(a, 0, 0),
                suggest: e => (canReach(e, 0, 0) ? "mouvement" : "recharge"),
                marks: () => [{ col: 0, row: 0 }],
                done: e => isCell(cellOf(e.p1), 0, 0)
            },
            {
                id: "fall", actions: ["mouvement"], hud: "hearts",
                setup: e => { e.p1.moveRange = 1; },
                accept: (e, a) => isCell(a, 0, 1),
                marks: () => [{ col: 0, row: 1 }]
            },
            {
                id: "safe", actions: ["mouvement", "recharge"],
                setup: e => { e.p1.placeAt(0, 0); e.p1.moveRange = 1; },
                accept: (e, a) => a.type === "recharge" || isSafeMove(e, a),
                marks: e => SpecialRules.getReachableCells(e.p1).toArray().filter(cell => cell.damage === 0),
                done: e => SpecialRules.getLevel(e.p1, e.p1.col, e.p1.row) === 1
            },
            // Adversaire 2 niveaux plus haut : l'attaque peut faire la moitié des dégâts
            { id: "attack", actions: ["attaque_normale"], setup: e => { e.p1.energy = Math.max(1, e.p1.energy); e.p2.placeAt(0, 0); e.p2.still = 0; } }
        ]
    },

    // Mode BPM : rythme et file d'attente
    {
        id: "bpm",
        rules: GamePresets.bpmTutoriel,
        map: "classicLayout",
        practice: { rules: GamePresets.bpmTutoriel, map: "classicLayout" },
        steps: [
            { id: "listen", info: true, focus: "metronome" },
            { id: "move", actions: ["mouvement"] },
            { id: "charge", actions: ["recharge"] },
            { id: "attack", actions: ["attaque_normale"], hud: "energy", setup: e => { e.p1.energy = Math.max(1, e.p1.energy); } },
            { id: "watch", actions: [], focus: "oppQueue", frame: "oppQueue", done: e => e.p2.hp < 3 },
            {
                id: "dodge", actions: ["mouvement"], frame: "myQueue",
                // L'attaque arrive au 2e BOOM : le temps de lire, puis de bouger
                setup: e => { e.p1.hp = 3; e.p2ActionQueue = [null, { type: "attaque_normale", ...cellOf(e.p1) }]; },
                failed: e => e.p1.hp < 3
            },
            {
                id: "feint", actions: ["attaque_normale"], frame: "oppQueue", feint: true,
                setup: e => { e.p1.energy = Math.max(1, e.p1.energy); },
                accept: (e, a) => !!a.feint
            },
            {
                ...finalFight, id: "finish", actions: ["mouvement", "attaque_normale", "recharge"], feint: true,
                opponent: () => null,
                suggest: e => (e.p1.energy >= 1 ? "attaque_normale" : "recharge")
            }
        ]
    }
];
