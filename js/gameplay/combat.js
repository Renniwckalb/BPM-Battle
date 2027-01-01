import { GameConfig } from '../core/config.js';
import { buildAttack, getAttackStrikes, resolveStrikes } from '../data/attacks.js';
import { effects } from '../render/effects.js';
import { SpecialRules } from './rules.js';
import { getReflectedDamage, startParry } from './parry.js';
import { getChances, getDefenseLevel, getImpactDelay, getPlayerLevel, isWorn, rollDamage, WEAR } from './accuracy.js';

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
 * Une feinte n'a de sens que si la file montre l'attaque sans montrer ses cases
 * @return {boolean} Vrai si les règles de la partie permettent les feintes
 */
export const canFeint = () => GameConfig.MODE_BPM && GameConfig.BPM_QUEUE_SIZE > 0 && !GameConfig.BPM_QUEUE_DETAILED;

/**
 * Mode BPM : ce que devient une action choisie mais pas validée au BOOM.
 *  - Recharge : jouée normalement. Parade : jouée sur place.
 *  - Attaque, spéciale ou ultime : feinte { type, feint: true }. Elle occupe la file comme une vraie attaque,
 *    mais ne frappe rien et ne coûte pas d'énergie (il faut quand même en avoir assez pour l'attaque montrée).
 * @param {string|null} button : Bouton d'action choisi
 * @param {Player} player : Joueur
 * @return {Object|null} Action à jouer (null = rien)
 */
export function buildUnconfirmedAction(button, player) {
    if (button === "recharge") return { type: "recharge" };
    if (button === "parade") return player.parries > 0 && !isWorn(player, 1) ? { type: "parade" } : null;
    if (!button?.startsWith("attaque") || !canFeint() || player.energy < getActionCost(button)) return null;
    return { type: button === "attaque_special2" ? "attaque_special" : button, feint: true };
}

/**
 * Génère une action aléatoire cohérente pour l'intelligence artificielle
 * @param {Player} p1 : Joueur adverse (cible)
 * @param {Player} p2 : Joueur contrôlé par l'IA
 * @return {Object} Action choisie par l'IA
 */
export function generateAIPick(p1, p2) {
    let randomPick = Math.random();
    if (shouldAIParry(p1, p2)) {
        // Une fois sur deux, elle se déplace en parant (toujours, si sa case est usée)
        const worn = isWorn(p2, 1);
        const move = worn || Math.random() < 0.5 ? generateAIMove(p2) : {};
        if (move.type === "mouvement") return { ...move, type: "parade" };
        if (!worn) return { type: "parade" };
    }
    // Cible plus haute : attaque moins souvent (sauf avec l'ultime), et cherche plutôt à recharger ou à monter
    const { full, half } = getChances(getPlayerLevel(p2), getDefenseLevel(p1, getImpactDelay()), p2.energy >= GameConfig.COST_ULTIMATE && randomPick > 0.75);
    if (Math.random() * 100 >= full + half / 2) return generateAIWait(p2);
    // Sa propre case haute ne la protégera plus : elle bouge une fois sur deux
    if (GameConfig.HEIGHT_ACCURACY && getPlayerLevel(p2) > 1 && p2.still + 1 >= WEAR.TURNS && Math.random() > 0.5) return generateAIMove(p2);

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
    }
    return generateAIMove(p2);
}

/**
 * L'IA pare-t-elle ce tour ? Surtout si un coup est déjà annoncé sur sa case, sinon de temps en temps.
 * @param {Player} target : Joueur adverse
 * @param {Player} ai : Joueur contrôlé par l'IA
 * @return {boolean} Vrai si elle pare
 */
function shouldAIParry(target, ai) {
    if (ai.parries <= 0) return false;
    if (ai.grid.getTile(ai.col, ai.row)?.isThreatened) return Math.random() < 0.35;
    return target.energy >= GameConfig.COST_NORMAL_ATTACK && Math.random() < 0.08;
}

/**
 * Tour de l'IA sans attaque : une recharge ou un déplacement
 * @param {Player} ai : Joueur contrôlé par l'IA
 * @return {Object} Action
 */
const generateAIWait = ai => (Math.random() > 0.5 ? { type: "recharge" } : generateAIMove(ai));

/**
 * Déplacement de l'IA : au hasard, mais les cases hautes (plus difficiles à toucher) sont choisies plus souvent
 * @param {Player} ai : Joueur contrôlé par l'IA
 * @return {Object} Action (recharge si aucune case ne convient)
 */
function generateAIMove(ai) {
    // L'IA évite les chutes qui blessent
    const cells = SpecialRules.getReachableCells(ai).toArray().filter(cell => cell.damage === 0);
    if (!cells.length) return { type: "recharge" };
    const weights = cells.map(({ col, row }) => (GameConfig.HEIGHT_ACCURACY ? SpecialRules.getLevel(ai, col, row) : 1));
    let pick = Math.random() * weights.reduce((sum, w) => sum + w, 0);
    const index = weights.findIndex(w => (pick -= w) < 0);
    const { col, row } = cells[Math.max(0, index)];
    return { type: "mouvement", col, row };
}

/**
 * Exécute une action immédiate (mouvement, parade ou recharge). Les attaques passent par applyAttack.
 * @param {Player} player : Joueur qui réalise l'action
 * @param {Object} action : Action à exécuter
 */
export function executeAction(player, action) {
    if (action.type === "parade" && (!isWorn(player) || SpecialRules.canMove(player, action.col, action.row))) startParry(player, action);
    // Parade { col, row } : le joueur se déplace aussi, sauf s'il n'a plus de parade
    if (action.type === "mouvement" || (player.parrying && Number.isInteger(action.col))) {
        // Case hors d'atteinte (message réseau invalide) : le joueur reste sur place
        const reachable = SpecialRules.getReachableCells(player);
        if (reachable.has(action.col, action.row)) {
            const damage = reachable.getDamage(action.col, action.row);
            player.moveTo(action.col, action.row);
            player.still = 0;
            effects.move(player);
            if (damage > 0) takeDamage(player, damage, "fall");   // Chute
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
    if (!attack || attack.feint) return;
    player.energy -= getActionCost(attack.type);
}

/**
 * Joue les frappes d'un tour sur une grille : attaque qui arrive et attaques déjà en cours (sur plusieurs tours)
 * @param {Object|null} attack : Attaque qui arrive ce tour
 * @param {Array<Object>} ongoing : Frappes lancées aux tours précédents et pas encore terminées
 * @param {Player} attacker : Joueur qui attaque
 * @param {Player} targetPlayer : Joueur ciblé
 * @param {Grid} targetGrid : Grille ciblée
 * @param {number} roll : Tirage du tour, dans [0, 1[ : décide si une attaque vers le haut touche
 * @return {Array<Object>} Frappes qui continuent au tour suivant
 */
export function applyAttack(attack, ongoing, attacker, targetPlayer, targetGrid, roll) {
    // Chaque frappe garde le niveau d'où elle a été lancée et son type, même si elle dure plusieurs tours
    const launched = getAttackStrikes(attack, targetGrid.cols, targetGrid.rows)
        .map(strike => ({ ...strike, level: attack.level, ultimate: attack.type === "attaque_ultime" }));
    const strikes = [...ongoing, ...launched];
    const { hits } = resolveStrikes(strikes);

    let damage = 0;
    hits.forEach(hit => {
        targetGrid.flashCell(hit.col, hit.row);
        const tile = targetGrid.getTile(hit.col, hit.row);
        if (tile && tile.occupant === targetPlayer) damage = Math.max(damage, hit.damage);
    });
    const onTarget = damage > 0;
    let parried = false, reduced = false, remaining = strikes;
    if (onTarget) {
        // Plusieurs attaques sur la même case : la mieux placée compte pour toutes
        const touching = strikes.filter(({ steps }) => steps[0].some(c => targetGrid.getTile(c.col, c.row)?.occupant === targetPlayer));
        const from = Math.max(...touching.map(({ level }) => level ?? getPlayerLevel(attacker)));
        const ultimate = touching.some(s => s.ultimate);
        const part = rollDamage(getChances(from, getDefenseLevel(targetPlayer), ultimate), roll);
        reduced = part < 1;
        damage *= part;
        if (targetPlayer.parrying && ultimate) effects.guardBreak(targetPlayer);
        else if (targetPlayer.parrying && damage > 0) {
            // Coup paré : il s'arrête là, même s'il devait frapper plusieurs tours
            parried = true;
            remaining = strikes.filter(s => !touching.includes(s));
        }
    }
    const missed = onTarget && damage === 0;

    effects.strike(targetGrid, hits, parried ? "parry" : damage > 0 ? "strike" : "whoosh", attack?.type);
    if (missed) effects.miss(targetPlayer);
    if (parried) {
        effects.parry(targetPlayer, reduced ? null : attacker);
        if (!reduced) takeDamage(attacker, getReflectedDamage(damage), "reflect");
    } else if (damage > 0) takeDamage(targetPlayer, damage);

    const next = resolveStrikes(remaining).next;
    targetGrid.markThreats(resolveStrikes(next).hits);
    return next;
}

/**
 * Retire des points de vie au joueur et déclenche un flash blanc sur son avatar
 * @param {Player} player : Joueur subissant les dégâts
 * @param {number} damage : Points de vie perdus (0.5 = un demi-cœur)
 * @param {string} [cause] : "fall" (chute) ou "reflect" (coup renvoyé par une parade)
 */
function takeDamage(player, damage, cause) {
    player.hp = Math.max(0, player.hp - damage);
    const delay = effects.damage(player, damage, cause);
    player.flashDamage(delay);
}
