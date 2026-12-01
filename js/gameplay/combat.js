import { GameConfig } from '../core/config.js';
import { getAttackCells } from '../data/attacks.js';
import { SpecialRules } from './rules.js';

/**
 * Génère une action aléatoire cohérente pour l'intelligence artificielle
 * @param {Player} p1 : Joueur adverse (cible)
 * @param {Player} p2 : Joueur contrôlé par l'IA
 * @return {Object} Action choisie par l'IA
 */
export function generateAIPick(p1, p2) {
    let randomPick = Math.random();
    if (p2.energy >= GameConfig.COST_SPECIAL_ATTACK && randomPick > 0.6) {
        return { type: "attaque_special", id: p2.specialAttack, col: p1.col, row: p1.row };
    } else if (p2.energy >= GameConfig.COST_NORMAL_ATTACK && randomPick > 0.3) {
        let targetCol = Math.random() > 0.3 ? p1.col : Math.floor(Math.random() * p1.grid.cols);
        let targetRow = Math.random() > 0.3 ? p1.row : Math.floor(Math.random() * p1.grid.rows);
        return { type: "attaque_normale", col: targetCol, row: targetRow };
    } else if (randomPick > 0.5) {
        return { type: "recharge" };
    } else {
        const reachable = Array.from(SpecialRules.getReachableCoords(p2));
        if (reachable.length > 0) {
            const [col, row] = reachable[Math.floor(Math.random() * reachable.length)].split(',').map(Number);
            return { type: "mouvement", col, row };
        }
        return { type: "recharge" };
    }
}

/**
 * Exécute une action immédiate (mouvement, recharge ou attaque directe)
 * @param {Player} attaquant : Joueur qui réalise l'action
 * @param {Player} defenseur : Joueur adverse
 * @param {Grid} grilleDefenseur : Grille du joueur adverse
 * @param {Object} action : Action à exécuter
 */
export function executeAction(attaquant, defenseur, grilleDefenseur, action) {
    if (!action) return;
    
    if (action.type === "mouvement") attaquant.moveTo(action.col, action.row);
    if (action.type === "recharge") attaquant.energy += 1;
    
    if (action.type === "attaque_normale") {
        attaquant.energy -= GameConfig.COST_NORMAL_ATTACK;
        resolveImpact(action, grilleDefenseur, defenseur);
    }
    
    if (action.type === "attaque_special") {
        attaquant.energy -= GameConfig.COST_SPECIAL_ATTACK;
        resolveImpact(action, grilleDefenseur, defenseur);
    }
}

/**
 * Applique l'impact d'une attaque issue de la file d'attente
 * @param {Object} attack : Attaque à résoudre
 * @param {Player} targetPlayer : Joueur ciblé
 * @param {Grid} targetGrid : Grille ciblée
 */
export function applyBpmAttack(attack, targetPlayer, targetGrid) {
    if (!attack) return;
    resolveImpact(attack, targetGrid, targetPlayer);
}

/**
 * Identifie les cases touchées par une attaque et applique les dégâts au joueur présent
 * @param {Object} attack : Données de l'attaque
 * @param {Grid} targetGrid : Grille où s'applique l'attaque
 * @param {Player} targetPlayer : Joueur susceptible d'être touché
 */
function resolveImpact(attack, targetGrid, targetPlayer) {
    const touched = new Set();
    getAttackCells(attack, targetGrid.cols, targetGrid.rows).forEach(({ col, row }) => {
        targetGrid.flashCell(col, row);
        const tile = targetGrid.getTile(col, row);
        if (tile && tile.occupant) touched.add(tile.occupant);
    });
    if (touched.has(targetPlayer)) takeDamage(targetPlayer);
}

/**
 * Retire un point de vie au joueur et déclenche un flash blanc sur son avatar
 * @param {Player} player : Joueur subissant les dégâts
 */
function takeDamage(player) {
    player.hp -= 1;
    player.flashDamage();
}