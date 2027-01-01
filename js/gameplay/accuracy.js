// --- PRÉCISION DES ATTAQUES SELON LA HAUTEUR ---
// Attaquer un joueur plus haut que soi peut ne faire que la moitié des dégâts.
// À niveau égal, de haut en bas, ou avec l'ultime, l'attaque fait toujours tous ses dégâts.
// Le raté (miss) est prêt mais à 0 % : il suffit de le régler dans HEIGHT_ODDS pour un niveau solo.
// Règles réglables à la création de la partie : HEIGHT_RULES (js/core/config.js).
// Niveaux comparés : celui de l'attaquant quand il lance l'attaque (c'est la chance affichée en visant, même si elle attend
// ensuite dans la pile), et celui de l'adversaire quand elle frappe (après les déplacements).

import { GameConfig, HEIGHT_RULES } from '../core/config.js';
import { SpecialRules } from './rules.js';

const clampInt = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;

/**
 * Nettoie les règles de hauteur (formulaire ou message réseau) : valeurs bornées, total des chances de 100 % au plus
 * @param {Object} [settings] : Règles de la partie
 * @return {Object} Règles de hauteur valides (valeur par défaut pour tout ce qui manque)
 */
export function normalizeHeightRules(settings) {
    const { HEIGHT_ACCURACY, HEIGHT_ODDS } = settings || {};
    return {
        HEIGHT_ACCURACY: HEIGHT_ACCURACY ?? HEIGHT_RULES.HEIGHT_ACCURACY,
        HEIGHT_ODDS: HEIGHT_RULES.HEIGHT_ODDS.map((base, i) => {
            const full = clampInt(HEIGHT_ODDS?.[i]?.full, 0, 100, base.full);
            return { full, miss: Math.min(100 - full, clampInt(HEIGHT_ODDS?.[i]?.miss, 0, 100, base.miss)) };
        })
    };
}

/** Niveau de la case d'un joueur */
export const getPlayerLevel = player => SpecialRules.getLevel(player, player.col, player.row);

/**
 * Usure : tours où une case haute protège un joueur qui n'en bouge pas (celui de l'arrivée compris).
 * Valeur choisie par simulation : sans limite, un joueur immobile au sommet gagnait 80 % des parties contre l'IA ; ici, environ 40 %.
 */
export const WEAR = { TURNS: 3 };

/**
 * Niveau qui protège un joueur : celui de sa case, ou le sol s'il n'a pas bougé depuis trop longtemps
 * @param {Player} player : Joueur visé
 * @param {number} [turnsAhead=0] : Prévision : tours qu'il passerait encore sans bouger
 * @return {number} Niveau
 */
export const getDefenseLevel = (player, turnsAhead = 0) => (player.still + turnsAhead >= WEAR.TURNS ? 1 : getPlayerLevel(player));

/**
 * Case haute qui ne protège plus un joueur resté trop longtemps : il ne peut alors parer qu'en se déplaçant
 * @param {Player} player : Joueur
 * @param {number} [turnsAhead=0] : Prévision : tours qu'il passerait encore sans bouger
 * @return {boolean} Vrai si la case est usée
 */
export const isWorn = (player, turnsAhead = 0) => GameConfig.HEIGHT_ACCURACY && player.still + turnsAhead >= WEAR.TURNS && getPlayerLevel(player) > 1;

/** Tours entre le choix d'une attaque et son impact (pile BPM comprise) */
export const getImpactDelay = () => 1 + GameConfig.BPM_QUEUE_SIZE;

/**
 * Chances d'une attaque
 * @param {number} from : Niveau de l'attaquant au lancement de l'attaque
 * @param {number} level : Niveau de la case visée
 * @param {boolean} [ultimate=false] : Attaque ultime (toujours tous les dégâts)
 * @return {{full: number, half: number, miss: number}} Pourcentages entiers, dont la somme fait 100
 */
export function getChances(from, level, ultimate = false) {
    const climb = level - from;
    if (!GameConfig.HEIGHT_ACCURACY || ultimate || climb <= 0) return { full: 100, half: 0, miss: 0 };
    const { full, miss } = GameConfig.HEIGHT_ODDS[Math.min(climb, GameConfig.HEIGHT_ODDS.length) - 1];
    return { full, half: 100 - full - miss, miss };
}

/**
 * Effet d'une attaque qui frappe la case de l'adversaire
 * @param {{full: number, half: number}} chances : Chances de l'attaque
 * @param {number} roll : Tirage, dans [0, 1[
 * @return {number} Part des dégâts : 1, 0.5 ou 0 (raté)
 */
export function rollDamage({ full, half }, roll) {
    const value = roll * 100;
    return value < full ? 1 : value < full + half ? 0.5 : 0;
}

/** Nombre au hasard à joindre à une action en ligne (entier de 32 bits) */
export const createSeed = () => Math.floor(Math.random() * 2 ** 32);

/** Vérifie un nombre reçu du réseau */
export const isSeed = seed => Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32;

/**
 * Tirages d'un tour en ligne : les mêmes sur les deux appareils, à partir du nombre envoyé par chaque joueur
 * @param {number} seed1 : Nombre du joueur 1
 * @param {number} seed2 : Nombre du joueur 2
 * @return {Function} Fonction renvoyant un nombre dans [0, 1[ (algorithme mulberry32)
 */
export function createSharedRandom(seed1, seed2) {
    let state = (seed1 ^ seed2) | 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
}
