import Tile from './tile.js';
import { SpecialAttacks } from '../core/attack.js';
import { SpecialRules } from '../core/rules.js';
import { ThemeColors } from '../core/config.js';
export default class Grid {
    // Marge du canvas hors-écran (laisse la place au halo néon)
    static MARGIN = 10;

    /**
     * Initialise une grille de jeu à partir d'une matrice de configuration.
     * @param {number} x : Position X sur le canvas
     * @param {number} y : Position Y sur le canvas
     * @param {number} cellSize : Taille d'une case en pixels
     * @param {string} color : Couleur de la grille
     * @param {Array<Array<number>>} layout : Matrice définissant les cases actives
     */
    constructor(x, y, cellSize, color, layout) {
        this.x = x;
        this.y = y;
        this.cellSize = cellSize;
        this.color = color;
        this.layout = layout;
        
        // Matrice
        this.rows = layout.length;
        this.cols = layout[0].length;
        
        // Création du réseau de tuiles
        this.tiles = [];
        for (let r = 0; r < this.rows; r++) {
            let rowTiles = [];
            for (let c = 0; c < this.cols; c++) {
                let isActive = layout[r][c] === 1;
                rowTiles.push(new Tile(c, r, isActive));
            }
            this.tiles.push(rowTiles);
        }
        
        this.selectedCol = -1;
        this.selectedRow = -1;

        this.offscreenCanvas = document.createElement('canvas');
        this.offscreenCtx = this.offscreenCanvas.getContext('2d');
        this.needsRedraw = true;
    }

    /**
     * Récupère la tuile aux coordonnées spécifiées.
     * @param {number} col : Colonne de la tuile
     * @param {number} row : Ligne de la tuile
     * @return {Tile|null} La tuile trouvée ou null si hors limites
     */
    getTile(col, row) {
        if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
            return this.tiles[row][col];
        }
        return null;
    }

    /**
     * Déclenche une animation visuelle d'attaque sur une case.
     * @param {number} col : Colonne de la case
     * @param {number} row : Ligne de la case
     */
    flashCell(col, row) {
        let tile = this.getTile(col, row);
        if (tile && tile.active) {
            tile.isAttacked = true;
            
            if (tile.flashTimer) {
                clearTimeout(tile.flashTimer);
            }
            
            tile.flashTimer = setTimeout(() => { 
                tile.isAttacked = false; 
                tile.flashTimer = null;
            }, 300);
        }
    }

    /**
     * Déclenche une animation visuelle d'attaque sur toute une colonne.
     * @param {number} col : Colonne à illuminer
     */
    flashColumn(col) {
        for (let r = 0; r < this.rows; r++) {
            this.flashCell(col, r);
        }
    }

    /**
     * Pré-dessine la grille statique dans un canvas hors-écran pour optimiser le rendu.
     */
    cacheStaticGrid() {
        const margin = Grid.MARGIN;
        const w = Math.ceil(this.cols * this.cellSize) + (margin * 2);
        const h = Math.ceil(this.rows * this.cellSize) + (margin * 2);

        if (w <= 0 || h <= 0) return;

        this.offscreenCanvas.width = w;
        this.offscreenCanvas.height = h;
        const octx = this.offscreenCtx;
        octx.clearRect(0, 0, w, h);

        const { gap, radius } = this.getCellShape();
        const size = this.cellSize - gap;

        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                let tile = this.tiles[r][c];
                if (!tile.active) continue;

                let caseX = (c * this.cellSize) + margin + gap / 2;
                let caseY = (r * this.cellSize) + margin + gap / 2;

                octx.beginPath();
                octx.roundRect(caseX, caseY, size, size, [radius * 0.4, radius]);

                // Fond verre teinté
                const grad = octx.createLinearGradient(caseX, caseY, caseX, caseY + size);
                grad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
                grad.addColorStop(1, "rgba(255, 255, 255, 0.01)");
                octx.fillStyle = grad;
                octx.fill();
                octx.globalAlpha = 0.12;
                octx.fillStyle = this.color;
                octx.fill();
                octx.globalAlpha = 1.0;

                // Bordure néon
                octx.strokeStyle = this.color;
                octx.lineWidth = 1.5;
                octx.shadowColor = this.color;
                octx.shadowBlur = 8;
                octx.stroke();
                octx.shadowBlur = 0;
            }
        }
        this.needsRedraw = false;
    }

    /**
     * Calcule l'espacement et l'arrondi des cases selon leur taille.
     * @return {{gap: number, radius: number}} Forme des cases
     */
    getCellShape() {
        return {
            gap: Math.max(2, this.cellSize * 0.06),
            radius: Math.max(3, this.cellSize * 0.14)
        };
    }

    /**
     * Remplit une case avec les coins arrondis du thème.
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {number} c : Colonne de la case
     * @param {number} r : Ligne de la case
     * @param {string} color : Couleur de remplissage
     * @param {number} [glow=0] : Intensité du halo lumineux
     */
    fillCell(ctx, c, r, color, glow = 0) {
        const { gap, radius } = this.getCellShape();
        const size = this.cellSize - gap;
        ctx.beginPath();
        ctx.roundRect(this.x + c * this.cellSize + gap / 2, this.y + r * this.cellSize + gap / 2, size, size, [radius * 0.4, radius]);
        ctx.fillStyle = color;
        if (glow > 0) {
            ctx.shadowColor = color;
            ctx.shadowBlur = glow;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    /**
     * Affiche la grille et les états dynamiques de ses cases.
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     */
    draw(ctx) {
        if (this.needsRedraw) this.cacheStaticGrid();
        const margin = Grid.MARGIN;

        if (this.offscreenCanvas.width > 0 && this.offscreenCanvas.height > 0) {
            ctx.drawImage(this.offscreenCanvas, this.x - margin, this.y - margin);
        }

        // Dessiner uniquement les états dynamiques
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                let tile = this.tiles[r][c];
                if (!tile.active) continue;

                if (tile.isAttacked) {
                    this.fillCell(ctx, c, r, ThemeColors.ATTACKED, 20);
                } else if (tile.isReachable) {
                    this.fillCell(ctx, c, r, ThemeColors.REACHABLE, 6);
                } else if (this.selectedCol === c && (this.selectedRow === -1 || this.selectedRow === r)) {
                    this.fillCell(ctx, c, r, ThemeColors.SELECTED);
                }
            }
        }
    }

    /**
     * Dessine un emplacement individuel de la file d'attente d'actions BPM.
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {Object|null} act : Action stockée dans cet emplacement
     * @param {number} queueX : Position X de la file
     * @param {number} boxY : Position Y de l'emplacement
     * @param {number} miniCellSize : Taille d'une mini-case
     * @param {number} boxWidth : Largeur du cadre
     * @param {number} boxHeight : Hauteur du cadre
     * @param {string} playerColor : Couleur du joueur attaquant
     * @param {boolean} showMiniGrid : Affiche la grille détaillée si vrai
     * @param {number} alpha : Opacité de l'emplacement
     */
    drawQueueSlot(ctx, act, queueX, boxY, miniCellSize, boxWidth, boxHeight, playerColor, showMiniGrid, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;
        
        if (showMiniGrid) {
        // Fond des cases, actions et grille intérieure grise
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                let tile = this.tiles[r][c];
                if (!tile || !tile.active) continue;
                let cellX = queueX + (c * miniCellSize);
                let cellY = boxY + (r * miniCellSize);
                
                // Fond de la case
                ctx.fillStyle = ThemeColors.SURFACE;
                ctx.fillRect(cellX, cellY, miniCellSize, miniCellSize);
                
                // Contenu de la case
                if (act) {
                    if (act.type === "attaque_normale" && act.col === c && act.row === r) {
                        ctx.fillStyle = playerColor;
                        ctx.fillRect(cellX, cellY, miniCellSize, miniCellSize);
                    } else if (act.type === "attaque_special") {
                        const attackDef = SpecialAttacks[act.id];
                        if (attackDef) {
                            let targets = attackDef.getTargets(act.col, act.row, this.cols, this.rows);
                            
                            let isTarget = targets.some(t => {
                                let wCol = (t.col % this.cols + this.cols) % this.cols;
                                let wRow = (t.row % this.rows + this.rows) % this.rows;
                                return wCol === c && wRow === r;
                            });
                                             
                            if (isTarget) {
                                ctx.fillStyle = ThemeColors.DANGER;
                                ctx.fillRect(cellX, cellY, miniCellSize, miniCellSize);
                            }
                        }
                    }
                }
                
                // Grille intérieure standard
                ctx.strokeStyle = ThemeColors.SURFACE_BORDER;
                ctx.lineWidth = 1;
                ctx.strokeRect(cellX, cellY, miniCellSize, miniCellSize);
            }
        }
        // Dessin du contour extérieur néon
        ctx.strokeStyle = playerColor;
        ctx.shadowColor = playerColor;
        ctx.shadowBlur = 6;
        ctx.lineWidth = 1.5;
        
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                let tile = this.tiles[r][c];
                if (!tile || !tile.active) continue;
                let cellX = queueX + (c * miniCellSize);
                let cellY = boxY + (r * miniCellSize);
                ctx.beginPath();
                
                // Bord Haut
                if (r === 0 || !this.tiles[r - 1][c].active) {
                    ctx.moveTo(cellX, cellY);
                    ctx.lineTo(cellX + miniCellSize, cellY);
                }
                // Bord Bas
                if (r === this.rows - 1 || !this.tiles[r + 1][c].active) {
                    ctx.moveTo(cellX, cellY + miniCellSize);
                    ctx.lineTo(cellX + miniCellSize, cellY + miniCellSize);
                }
                // Bord Gauche
                if (c === 0 || !this.tiles[r][c - 1].active) {
                    ctx.moveTo(cellX, cellY);
                    ctx.lineTo(cellX, cellY + miniCellSize);
                }
                // Bord Droit
                if (c === this.cols - 1 || !this.tiles[r][c + 1].active) {
                    ctx.moveTo(cellX + miniCellSize, cellY);
                    ctx.lineTo(cellX + miniCellSize, cellY + miniCellSize);
                }
                
                ctx.stroke();
            }
        }
        } else {
            let iconSize = Math.min(boxWidth, boxHeight);
            let offsetX = queueX + (boxWidth - iconSize) / 2;
            let offsetY = boxY + (boxHeight - iconSize) / 2;
            
            ctx.beginPath();
            ctx.roundRect(offsetX, offsetY, iconSize, iconSize, [3, 9]);
            ctx.fillStyle = ThemeColors.SURFACE;
            ctx.fill();
            ctx.strokeStyle = ThemeColors.SURFACE_BORDER;
            ctx.lineWidth = 1;
            ctx.stroke();
            
            if (act) {
                if (act.type === "attaque_normale") {
                    ctx.fillStyle = playerColor;
                    ctx.shadowColor = playerColor;
                    ctx.shadowBlur = 10;
                    ctx.beginPath();
                    ctx.arc(offsetX + iconSize/2, offsetY + iconSize/2, iconSize/3, 0, Math.PI*2);
                    ctx.fill();
                } else if (act.type === "attaque_special") {
                    ctx.fillStyle = ThemeColors.DANGER;
                    ctx.shadowColor = ThemeColors.DANGER;
                    ctx.shadowBlur = 10;
                    ctx.beginPath();
                    ctx.roundRect(offsetX + 5, offsetY + 5, iconSize - 10, iconSize - 10, [2, 6]);
                    ctx.fill();
                }
            }
        }
        ctx.restore();
    }

    /**
     * Dessine la file d'attente complète des attaques à venir sur le côté de la grille.
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {Array<Object|null>} queue : File d'actions en attente
     * @param {number} queueSize : Taille maximale de la file
     * @param {string} playerColor : Couleur du joueur associé
     * @param {string} side : Côté d'affichage ("left" ou "right")
     * @param {number} [slideAnim=0] : Progression de l'animation de glissement
     * @param {string} [direction="up"] : Sens de défilement ("up" ou "down")
     * @param {boolean} [showMiniGrid=false] : Active le rendu détaillé
     */
    drawQueue(ctx, queue, queueSize, playerColor, side, slideAnim = 0, direction = "up", showMiniGrid = false) {
        if (!queue || queueSize === 0) return;
        

        const dims = this.getQueueDimensions(ctx.canvas.height, queueSize);
        
        let queueX = (side === "left") ? this.x - dims.boxWidth - 20 : this.x + (this.cols * this.cellSize) + 20;
        let queueY = this.y;
        
        for (let i = 0; i < queueSize; i++) {
            let act = queue[i];
            let displayIndex = (direction === "down") ? (queueSize - 1 - i) : i;
            let boxY = queueY + ((displayIndex + (direction === "down" ? -slideAnim : slideAnim)) * dims.slotHeight);
            
            let alpha = 1.0;
            if (slideAnim > 0 && i === queueSize - 1) {
                if (direction === "down" && i === 0) alpha = slideAnim;
                else if (direction === "up" && i === queueSize - 1) alpha = 1.0 - slideAnim;
            }
            
            this.drawQueueSlot(ctx, act, queueX, boxY, dims.miniCellSize, dims.boxWidth, dims.boxHeight, playerColor, showMiniGrid, alpha);
        }
    }

    /**
     * Calcule les dimensions d'affichage de la file d'attente selon la hauteur de l'écran.
     * @param {number} canvasHeight : Hauteur totale du canvas
     * @param {number} queueSize : Nombre d'emplacements dans la file
     * @return {{miniCellSize: number, boxWidth: number, boxHeight: number, slotHeight: number}} Dimensions calculées
     */
    getQueueDimensions(canvasHeight, queueSize) {
        let queueSpacing = 15;
        let maxAvailableHeight = canvasHeight * 0.8;
        let maxSlotHeight = maxAvailableHeight / queueSize;
        let maxMiniGridHeight = maxSlotHeight - queueSpacing;
        let dynamicCellSize = maxMiniGridHeight / this.rows;
        let miniCellSize = Math.max(10, Math.min(dynamicCellSize, this.cellSize / 4));
        
        let boxWidth = this.cols * miniCellSize;
        let boxHeight = this.rows * miniCellSize;
        let slotHeight = boxHeight + queueSpacing;
        
        return { miniCellSize, boxWidth, boxHeight, slotHeight };
    }

    /**
     * Retourne la tuile active correspondant aux coordonnées d'un clic sur l'écran.
     * @param {number} clickX : Coordonnée X du clic
     * @param {number} clickY : Coordonnée Y du clic
     * @return {Tile|null} Tuile cliquée ou null
     */
    getClickedCell(clickX, clickY) {
        let width = this.cols * this.cellSize;
        let height = this.rows * this.cellSize;

        if (clickX < this.x || clickX > this.x + width ||
            clickY < this.y || clickY > this.y + height) {
            return null;
        }

        let col = Math.floor((clickX - this.x) / this.cellSize);
        let row = Math.floor((clickY - this.y) / this.cellSize);
        
        let tile = this.getTile(col, row);

        if (tile && tile.active) {
            return tile;
        }
        
        return null;
    }

    /**
     * Met en surbrillance toutes les cases où le joueur peut se déplacer.
     * @param {Player} player : Joueur souhaitant se déplacer
     */
    highlightValidMoves(player) {
        const reachable = SpecialRules.getReachableCoords(player);
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                this.tiles[r][c].isReachable = reachable.has(`${c},${r}`);
            }
        }
    }

    /**
     * Réinitialise la surbrillance de déplacement sur toute la grille.
     */
    clearHighlights() {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                this.tiles[r][c].isReachable = false;
            }
        }
    }
}