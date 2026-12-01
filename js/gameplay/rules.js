// js/gameplay/rules.js
import { GameConfig } from '../core/config.js';

export const SpecialRules = {
    /**
     * Initialise la portée de déplacement du joueur selon la configuration
     * @param {Player} player - Joueur à initialiser
     */
    initPlayer(player) {
        player.moveRange = GameConfig.LIMITED_MOVE_RANGE ? 1 : Infinity;
    },

    /**
     * Calcule toutes les coordonnées accessibles par le joueur
     * @param {Player} player - Joueur concerné
     * @return {Set<string>} Ensemble des coordonnées au format "col,row"
     */
    getReachableCoords(player) {
        const grid = player.grid;
        const reachable = new Set();

        if (!GameConfig.LIMITED_MOVE_RANGE) {
            for (let r = 0; r < grid.rows; r++) {
                for (let c = 0; c < grid.cols; c++) {
                    if ((c !== player.col || r !== player.row) && player.canMoveTo(c, r)) {
                        reachable.add(`${c},${r}`);
                    }
                }
            }
            return reachable;
        }

        // Point de départ
        let frontier = [{ col: player.col, row: player.row }];
        const dirs = [
            { dc: 0, dr: -1 }, // Haut
            { dc: 0, dr: 1 },  // Bas
            { dc: -1, dr: 0 }, // Gauche
            { dc: 1, dr: 0 }   // Droite
        ];

        // Cas récursif
        for (let step = 0; step < player.moveRange; step++) {
            const nextFrontier = [];
            for (const pos of frontier) {
                for (const { dc, dr } of dirs) {
                    const nc = pos.col + dc;
                    const nr = pos.row + dr;
                    const key = `${nc},${nr}`;
                    if (nc === player.col && nr === player.row) continue;
                    if (!reachable.has(key) && player.canMoveTo(nc, nr)) {
                        reachable.add(key);
                        nextFrontier.push({ col: nc, row: nr });
                    }
                }
            }
            frontier = nextFrontier;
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
        if (targetCol === player.col && targetRow === player.row) return false;
        if (!GameConfig.LIMITED_MOVE_RANGE) return player.canMoveTo(targetCol, targetRow);

        return this.getReachableCoords(player).has(`${targetCol},${targetRow}`);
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