import { GameConfig } from '../core/config.js';

export default class Player {
    /**
     * Crée un joueur et le place sur sa grille
     * @param {Grid} grid : Grille associée au joueur
     * @param {number} startCol : Colonne de départ
     * @param {number} startRow : Ligne de départ
     * @param {string} color : Couleur du joueur
     * @param {number} [width=1] : Largeur en cases
     * @param {number} [height=1] : Hauteur en cases
     */
    constructor(grid, startCol, startRow, color, width = 1, height = 1) {
        this.grid = grid;
        this.color = color;
        this.hp = GameConfig.MAX_HP;
        this.energy = 0;
        this.specialAttack = "col";

        this.width = width;
        this.height = height;

        this.occupiedTiles = [];

        this.visualCol = startCol;
        this.visualRow = startRow;
        
        this.moveRange = 1;
        
        this.placeAt(startCol, startRow);
    }

    /**
     * Retourne la colonne actuelle du joueur
     * @return {number} Colonne occupée
     */
    get col() { return this.occupiedTiles.length > 0 ? this.occupiedTiles[0].col : 0; }
    /**
     * Retourne la ligne actuelle du joueur
     * @return {number} Ligne occupée
     */
    get row() { return this.occupiedTiles.length > 0 ? this.occupiedTiles[0].row : 0; }

    /**
     * Positionne le joueur sur les tuiles à partir des coordonnées données
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     */
    placeAt(col, row) {
        this.occupiedTiles.forEach(tile => {
            if (tile.occupant === this) tile.occupant = null;
        });
        this.occupiedTiles = [];

        for (let r = 0; r < this.height; r++) {
            for (let c = 0; c < this.width; c++) {
                let tile = this.grid.getTile(col + c, row + r);
                if (tile) {
                    tile.occupant = this;
                    this.occupiedTiles.push(tile);
                }
            }
        }
    }

    /**
     * Vérifie si toutes les tuiles nécessaires au placement sont actives
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     * @return {boolean} Vrai si la zone est praticable
     */
    canMoveTo(col, row) {
        for (let r = 0; r < this.height; r++) {
            for (let c = 0; c < this.width; c++) {
                let tile = this.grid.getTile(col + c, row + r);
                if (!tile || !tile.active) return false;
            }
        }
        return true;
    }

    /**
     * Déplace le joueur vers les coordonnées cibles en restant dans les limites
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     */
    moveTo(col, row) {
        // On empêche le joueur de déborder en bas ou à droite
        let targetCol = Math.min(col, this.grid.cols - this.width);
        let targetRow = Math.min(row, this.grid.rows - this.height);
        
        // Sécurité supplémentaire
        targetCol = Math.max(0, targetCol);
        targetRow = Math.max(0, targetRow);

        // On vérifie si la zone calculée est bien valide et sans trous
        if (this.canMoveTo(targetCol, targetRow)) {
            this.placeAt(targetCol, targetRow);
        }
    }

    /**
     * Dessine l'avatar du joueur avec interpolation fluide de position
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     */
    draw(ctx) {
        if (this.occupiedTiles.length === 0) return;

        this.visualCol += (this.col - this.visualCol) * 0.15;
        this.visualRow += (this.row - this.visualRow) * 0.15;

        // Le centre visuel est calculé au milieu de TOUTES les tuiles occupées
        let centerX = this.grid.x + (this.visualCol * this.grid.cellSize) + ((this.width * this.grid.cellSize) / 2);
        let centerY = this.grid.y + (this.visualRow * this.grid.cellSize) + ((this.height * this.grid.cellSize) / 2);
        
        // On étire le rayon selon la taille
        let radiusX = (this.width * this.grid.cellSize) * 0.4;
        let radiusY = (this.height * this.grid.cellSize) * 0.4;

        ctx.save();

        // Anneau lumineux pulsé
        const pulse = 1 + Math.sin(Date.now() / 400) * 0.05;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX * 1.18 * pulse, radiusY * 1.18 * pulse, 0, 0, Math.PI * 2);
        ctx.strokeStyle = this.color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Orbe avec reflet pastel
        const grad = ctx.createRadialGradient(
            centerX - radiusX * 0.35, centerY - radiusY * 0.4, Math.min(radiusX, radiusY) * 0.1,
            centerX, centerY, Math.max(radiusX, radiusY)
        );
        grad.addColorStop(0, "#FFFFFF");
        grad.addColorStop(0.35, this.color);
        grad.addColorStop(1, this.color);

        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 22;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.restore();
    }
}