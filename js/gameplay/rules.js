// js/gameplay/rules.js
import { GameConfig } from '../core/config.js';

// Relief : effet de la différence de niveau entre deux cases
export const RELIEF = {
    MAX_CLIMB: 1,      // Niveaux qu'on peut monter d'un coup
    CLIMB_COST: 2,     // Coût d'un pas qui monte (1 à plat ou en descente)
    SAFE_FALL: 1,      // Niveaux qu'on peut descendre d'un coup sans se blesser
    FALL_DAMAGE: 0.5   // Cœurs perdus par niveau de chute supplémentaire
};

export const SpecialRules = {
    /**
     * Initialise la portée de déplacement du joueur selon la configuration
     * @param {Player} player - Joueur à initialiser
     */
    initPlayer(player) {
        player.moveRange = GameConfig.LIMITED_MOVE_RANGE ? 1 : Infinity;
    },

    /**
     * Effet du relief entre deux niveaux
     * @param {number} from - Niveau de départ
     * @param {number} to - Niveau d'arrivée
     * @return {{cost: number, damage: number}|null} Coût en déplacement et cœurs perdus (null = trop haut)
     */
    getStep(from, to) {
        const climb = to - from;
        if (climb > RELIEF.MAX_CLIMB) return null;
        return {
            cost: climb > 0 ? RELIEF.CLIMB_COST : 1,
            damage: this.getFallDamage(from, to)
        };
    },

    /**
     * Cœurs perdus en passant d'un niveau à un autre
     * @param {number} from - Niveau de départ
     * @param {number} to - Niveau d'arrivée
     * @return {number} Cœurs perdus (0 si on monte, si la descente est douce ou si la règle est désactivée)
     */
    getFallDamage(from, to) {
        if (!GameConfig.FALL_DAMAGE) return 0;
        return Math.max(0, from - to - RELIEF.SAFE_FALL) * RELIEF.FALL_DAMAGE;
    },

    /**
     * Niveau d'un joueur posé sur une case (la plus haute s'il en occupe plusieurs)
     * @param {Player} player - Joueur concerné
     * @param {number} col - Colonne
     * @param {number} row - Ligne
     * @return {number} Niveau
     */
    getLevel(player, col, row) {
        let level = 1;
        for (let r = 0; r < player.height; r++) {
            for (let c = 0; c < player.width; c++) level = Math.max(level, player.grid.getTile(col + c, row + r)?.height || 1);
        }
        return level;
    },

    /**
     * Calcule toutes les cases accessibles par le joueur.
     *  - Portée libre : déplacement direct.
     *  - Portée limitée : déplacement case par case, chaque pas qui monte coûte plus cher.
     * Dans les deux cas, la chute compare la case de départ et la case d'arrivée du tour : passer par une
     * marche n'évite les dégâts que si on s'y arrête.
     * @param {Player} player - Joueur concerné
     * @return {Map<string, {cost: number, damage: number}>} Clé "col,row" → coût et cœurs perdus
     */
    getReachableCells(player) {
        const grid = player.grid;
        const start = `${player.col},${player.row}`;
        const reachable = new Map();

        if (!GameConfig.LIMITED_MOVE_RANGE) {
            const level = this.getLevel(player, player.col, player.row);
            for (let r = 0; r < grid.rows; r++) {
                for (let c = 0; c < grid.cols; c++) {
                    if (`${c},${r}` === start || !player.canMoveTo(c, r)) continue;
                    const step = this.getStep(level, this.getLevel(player, c, r));
                    if (step) reachable.set(`${c},${r}`, step);
                }
            }
            return reachable;
        }

        // Coût du chemin le plus court vers chaque case (une case est revisitée si on trouve moins cher)
        const startLevel = this.getLevel(player, player.col, player.row);
        const costs = new Map([[start, 0]]);
        const queue = [{ col: player.col, row: player.row, cost: 0 }];
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];   // Haut, bas, gauche, droite
        while (queue.length) {
            const pos = queue.shift();
            const level = this.getLevel(player, pos.col, pos.row);
            for (const [dc, dr] of dirs) {
                const col = pos.col + dc, row = pos.row + dr;
                if (!player.canMoveTo(col, row)) continue;
                const targetLevel = this.getLevel(player, col, row);
                const step = this.getStep(level, targetLevel);
                if (!step) continue;
                const key = `${col},${row}`, cost = pos.cost + step.cost;
                if (cost > player.moveRange || cost >= (costs.get(key) ?? Infinity)) continue;

                costs.set(key, cost);
                reachable.set(key, { cost, damage: this.getFallDamage(startLevel, targetLevel) });
                queue.push({ col, row, cost });
            }
        }
        return reachable;
    },

    /**
     * Vérifie si le joueur peut se déplacer sur la case cible
     * @param {Player} player - Joueur qui se déplace
     * @param {number} targetCol - Colonne cible
     * @param {number} targetRow - Ligne cible
     * @return {boolean} Vrai si le déplacement est autorisé
     */
    canMove(player, targetCol, targetRow) {
        return this.getReachableCells(player).has(`${targetCol},${targetRow}`);
    },

    /**
     * Met à jour la portée du joueur à la fin du tour
     * @param {Player} player - Joueur concerné
     * @param {Object} action - Action exécutée durant le tour
     */
    onTurnEnd(player, action) {
        if (!GameConfig.LIMITED_MOVE_RANGE) return;

        if (action && action.type === "mouvement") {
            player.moveRange = 1;
        } else {
            const maxGridRange = (player.grid.cols - 1) + (player.grid.rows - 1);
            player.moveRange = Math.min(maxGridRange, player.moveRange + 1);
        }
    }
};