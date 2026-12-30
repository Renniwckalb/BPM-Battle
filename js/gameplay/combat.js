import { GameConfig } from '../core/config.js';
import { buildAttack, getAttackStrikes, resolveStrikes } from '../data/attacks.js';
import { effects } from '../render/effects.js';
import { SpecialRules } from './rules.js';

/**
 * Coût en énergie d'une action
 * @param {string} type : Type d'action ou de bouton (0 pour un déplacement ou une recharge)
 * @return {number} Énergie nécessaire
 */
export function getActionCost(type) {
    switch (type) {
        case "attaque_normale": return GameConfig.COST_NORMAL_ATTACK;
        case "attaque_special":
        case "attaque_special2": return GameConfig.COST_SPECIAL_ATTACK;
        case "attaque_ultime": return GameConfig.COST_ULTIMATE;
        default: return 0;
    }
}

/**
 * Génère une action aléatoire cohérente pour l'intelligence artificielle
 * @param {Player} p1 : Joueur adverse (cible)
 * @param {Player} p2 : Joueur contrôlé par l'IA
 * @return {Object} Action choisie par l'IA
 */
export function generateAIPick(p1, p2) {
    let randomPick = Math.random();
    if (p2.energy >= GameConfig.COST_ULTIMATE && randomPick > 0.75) {
        return buildAttack("attaque_ultime", p2.specialAttacks, p1.col, p1.row);
    } else if (p2.energy >= GameConfig.COST_SPECIAL_ATTACK && randomPick > 0.6) {
        const special = Math.random() > 0.5 ? "attaque_special" : "attaque_special2";
        return buildAttack(special, p2.specialAttacks, p1.col, p1.row);
    } else if (p2.energy >= GameConfig.COST_NORMAL_ATTACK && randomPick > 0.3) {
        let targetCol = Math.random() > 0.3 ? p1.col : Math.floor(Math.random() * p1.grid.cols);
        let targetRow = Math.random() > 0.3 ? p1.row : Math.floor(Math.random() * p1.grid.rows);
        return { type: "attaque_normale", col: targetCol, row: targetRow };
    } else if (randomPick > 0.5) {
        return { type: "recharge" };
    } else {
        const cells = Array.from(SpecialRules.getReachableCells(p2));
        // L'IA évite les chutes qui blessent
        const reachable = cells.filter(([, move]) => move.damage === 0).map(([key]) => key);
        if (reachable.length > 0) {
            const [col, row] = reachable[Math.floor(Math.random() * reachable.length)].split(',').map(Number);
            return { type: "mouvement", col, row };
        }
        return { type: "recharge" };
    }
}

/**
 * Exécute une action immédiate (mouvement ou recharge). Les attaques passent par applyAttack.
 * @param {Player} player : Joueur qui réalise l'action
 * @param {Object} action : Action à exécuter
 */
export function executeAction(player, action) {
    if (action.type === "mouvement") {
        // Case hors d'atteinte (message réseau invalide) : le joueur reste sur place
        const move = SpecialRules.getReachableCells(player).get(`${action.col},${action.row}`);
        if (move) {
            player.moveTo(action.col, action.row);
            effects.move(player);
            if (move.damage > 0) takeDamage(player, move.damage, true);   // Chute
        }
    }
    if (action.type === "recharge") {
        player.energy += 1;
        effects.recharge(player);
    }
}

/**
 * Déduit l'énergie appropriée en fonction du type d'attaque
 * @param {Player} player : Joueur qui attaque
 * @param {Object} attack : Objet représentant l'attaque 
 */
export function consumeAttackEnergy(player, attack) {
    if (!attack) return;
    player.energy -= getActionCost(attack.type);
}

/**
 * Joue les frappes d'un tour sur une grille : attaque qui arrive et attaques déjà en cours (sur plusieurs tours)
 * @param {Object|null} attack : Attaque qui arrive ce tour
 * @param {Array<Object>} ongoing : Frappes lancées aux tours précédents et pas encore terminées
 * @param {Player} targetPlayer : Joueur ciblé
 * @param {Grid} targetGrid : Grille ciblée
 * @return {Array<Object>} Frappes qui continuent au tour suivant
 */
export function applyAttack(attack, ongoing, targetPlayer, targetGrid) {
    const strikes = [...ongoing, ...getAttackStrikes(attack, targetGrid.cols, targetGrid.rows)];
    const { hits, next } = resolveStrikes(strikes);

    let damage = 0;
    hits.forEach(hit => {
        targetGrid.flashCell(hit.col, hit.row);
        const tile = targetGrid.getTile(hit.col, hit.row);
        if (tile && tile.occupant === targetPlayer) damage = Math.max(damage, hit.damage);
    });
    effects.strike(targetGrid, hits, damage > 0, attack?.type);
    if (damage > 0) takeDamage(targetPlayer, damage);

    targetGrid.markThreats(resolveStrikes(next).hits);
    return next;
}

/**
 * Retire des points de vie au joueur et déclenche un flash blanc sur son avatar
 * @param {Player} player : Joueur subissant les dégâts
 * @param {number} damage : Points de vie perdus (0.5 = un demi-cœur)
 * @param {boolean} [fall=false] : Dégâts de chute
 */
function takeDamage(player, damage, fall = false) {
    player.hp = Math.max(0, player.hp - damage);
    player.flashDamage();
    effects.damage(player, damage, fall);
}
