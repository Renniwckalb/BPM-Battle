import { GameConfig } from '../core/config.js';
import { SpecialAttacks } from '../core/attack.js';
import { SpecialRules } from '../core/rules.js';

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
    let cibles = [];
    
    if (attack.type === "attaque_normale") {
        cibles.push({ col: attack.col, row: attack.row });
    } else if (attack.type === "attaque_special") {
        const attackDef = SpecialAttacks[attack.id];
        if (attackDef) {
            cibles = attackDef.getTargets(attack.col, attack.row, targetGrid.cols, targetGrid.rows);
        }
    }
    
    if (cibles.length > 0) {
        let entitesTouchees = new Set();
        
        cibles.forEach(cible => {
            let wCol = (cible.col % targetGrid.cols + targetGrid.cols) % targetGrid.cols;
            let wRow = (cible.row % targetGrid.rows + targetGrid.rows) % targetGrid.rows;
            
            targetGrid.flashCell(wCol, wRow);
            
            let tile = targetGrid.getTile(wCol, wRow);
            if (tile && tile.occupant) {
                entitesTouchees.add(tile.occupant);
            }
        });
        
        entitesTouchees.forEach(entite => {
            if (entite === targetPlayer) takeDamage(targetPlayer);
        });
    }
}

/**
 * Retire un point de vie au joueur et déclenche un flash blanc sur son avatar
 * @param {Player} player : Joueur subissant les dégâts
 */
function takeDamage(player) {
    player.hp -= 1;
    if (!player.baseColor) player.baseColor = player.color;
    player.color = "white";
    if (player.damageTimer) clearTimeout(player.damageTimer);
    player.damageTimer = setTimeout(() => { player.color = player.baseColor; }, 150);
}