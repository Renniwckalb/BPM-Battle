// --- PARADE ---
// Le joueur passe son tour à se protéger, sur place ou sur la case où il se déplace (les déplacements passent avant les
// attaques : il parie que l'adversaire a deviné où il irait). Si un coup frappe sa case, il ne perd rien, le coup s'arrête, et une partie des
// dégâts revient à l'attaquant. Chaque essai use une parade, réussi ou non. L'ultime brise la parade.
// Un coup déjà réduit par la hauteur est bloqué, mais pas renvoyé. Sur une case haute usée, on ne pare qu'en se déplaçant.

import { GameConfig } from '../core/config.js';
import { effects } from '../render/effects.js';

/** Nombre maximum de parades réglable par partie */
export const MAX_PARRIES = 5;

/** Part des dégâts renvoyée, arrondie au demi-cœur supérieur */
export const PARRY = { REFLECT: 0.5 };

/**
 * Nettoie le nombre de parades (formulaire ou message réseau)
 * @param {number} value : Valeur reçue
 * @return {number} Entier de 0 à MAX_PARRIES (valeur de base si elle est invalide)
 */
export const normalizeParries = value => (Number.isFinite(value) ? Math.max(0, Math.min(MAX_PARRIES, Math.round(value))) : 3);

/** Remet les parades d'un joueur à neuf (début de partie) */
export function resetParries(player) {
    player.parries = GameConfig.PARRIES;
    player.parrying = false;
    player.guardAt = 0;
    player.hpHoldUntil = 0;
}

/**
 * Début du tour : le joueur se met en garde s'il a choisi de parer et qu'il lui reste une parade
 * @param {Player} player : Joueur
 * @param {Object} action : Son action
 */
export function startParry(player, action) {
    player.parrying = action.type === "parade" && player.parries > 0;
    if (!player.parrying) return;
    player.parries--;
    effects.guard(player);
}

/**
 * Cœurs renvoyés à l'attaquant par une parade réussie
 * @param {number} damage : Dégâts du coup paré
 * @return {number} Cœurs perdus par l'attaquant
 */
export const getReflectedDamage = damage => Math.ceil(damage * PARRY.REFLECT * 2) / 2;
