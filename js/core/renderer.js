import { GameConfig, ThemeColors } from './config.js';
import * as UI from '../ui/ui.js';

export default class Renderer {
    /**
     * Initialise le moteur de rendu et lance la boucle d'affichage
     * @param {GameEngine} engine - Instance du moteur de jeu
     */
    constructor(engine) {
        this.engine = engine;
        this.canvas = document.getElementById("gameCanvas");
        this.ctx = this.canvas.getContext("2d");
        this.bgCanvas = document.createElement("canvas");

        window.addEventListener("resize", () => this.resizeCanvas());
        this.resizeCanvas();

        // Boucle de rendu
        this.gameLoop = this.gameLoop.bind(this);
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Redimensionne le canvas et recalcule la position des grilles
     */
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.cacheBackground();
                 
        let myGrid = (this.engine.myRole === "p2") ? this.engine.gridPlayer2 : this.engine.gridPlayer1;
        let oppGrid = (this.engine.myRole === "p2") ? this.engine.gridPlayer1 : this.engine.gridPlayer2;

        // Calcul dynamique de la taille de base
        let maxRows = myGrid.rows + oppGrid.rows;
        let maxCols = Math.max(myGrid.cols, oppGrid.cols);
        let baseCellSize = Math.min(this.canvas.width / (maxCols + 2.5), this.canvas.height / (maxRows + 1.5));

        // Grille du joueur
        myGrid.cellSize = baseCellSize * 0.90;
        myGrid.x = (this.canvas.width - (myGrid.cols * myGrid.cellSize)) / 2;
        myGrid.y = this.canvas.height - (myGrid.rows * myGrid.cellSize) - 100;

        // Grille de l'adversaire
        oppGrid.cellSize = baseCellSize * 0.65;
        oppGrid.x = (this.canvas.width - (oppGrid.cols * oppGrid.cellSize)) / 2;
        
        // Sécurité anti-chevauchement
        let idealOppY = Math.max(140, this.canvas.height * 0.15);
        let bottomOfOppGrid = idealOppY + (oppGrid.rows * oppGrid.cellSize);
        
        if (bottomOfOppGrid > myGrid.y - 20) {
            oppGrid.y = myGrid.y - (oppGrid.rows * oppGrid.cellSize) - 20; 
        } else {
            oppGrid.y = idealOppY;
        }
        this.engine.gridPlayer1.needsRedraw = true;
        this.engine.gridPlayer2.needsRedraw = true;
    }

    /**
     * Pré-dessine le fond (dégradé + quadrillage néon) dans un canvas hors-écran
     */
    cacheBackground() {
        const w = this.canvas.width, h = this.canvas.height;
        this.bgCanvas.width = w;
        this.bgCanvas.height = h;
        const bg = this.bgCanvas.getContext("2d");

        // Dégradé radial
        const grad = bg.createRadialGradient(w / 2, -h * 0.1, 0, w / 2, h * 0.4, Math.max(w, h));
        grad.addColorStop(0, ThemeColors.BG_GLOW);
        grad.addColorStop(0.5, ThemeColors.BG);
        grad.addColorStop(1, ThemeColors.BG_DEEP);
        bg.fillStyle = grad;
        bg.fillRect(0, 0, w, h);

        // Quadrillage cyber
        const step = 40;
        bg.strokeStyle = ThemeColors.GRID_LINE;
        bg.lineWidth = 1;
        bg.beginPath();
        for (let x = (w / 2) % step; x < w; x += step) { bg.moveTo(x + 0.5, 0); bg.lineTo(x + 0.5, h); }
        for (let y = 0; y < h; y += step) { bg.moveTo(0, y + 0.5); bg.lineTo(w, y + 0.5); }
        bg.stroke();

        // Halo pastel derrière la grille du joueur
        const halo = bg.createRadialGradient(w / 2, h * 0.7, 0, w / 2, h * 0.7, Math.max(w, h) * 0.6);
        halo.addColorStop(0, "rgba(255, 158, 219, 0.10)");
        halo.addColorStop(0.5, "rgba(125, 243, 255, 0.04)");
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        bg.fillStyle = halo;
        bg.fillRect(0, 0, w, h);
    }

    /**
     * Boucle principale de rendu appelée à chaque image
     */
    gameLoop() {
        this.ctx.drawImage(this.bgCanvas, 0, 0);
        
        this.engine.gridPlayer1.draw(this.ctx);
        this.engine.gridPlayer2.draw(this.ctx);
        this.engine.p1.draw(this.ctx);
        this.engine.p2.draw(this.ctx);

        if (this.engine.gameMode && this.engine.gameMode.startsWith("tutorial")) {
            this.engine.tutorial.drawHighlight(this.ctx);
        }
        
        if (GameConfig.MODE_BPM && this.engine.gameMode !== "tutorial") {
            this.drawBpmUI(this.ctx);
        }

        if (GameConfig.BPM_QUEUE_SIZE > 0 && this.engine.gameMode !== "tutorial") {
            this.drawQueues(this.ctx);
        }
        
        UI.updateHUD(this.engine.myRole, this.engine.p1, this.engine.p2, this.engine.isResolving);
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Dessine les files d'attente d'actions des deux joueurs
     * @param {CanvasRenderingContext2D} ctx - Contexte graphique du canvas
     */
    drawQueues(ctx) {
        if (this.engine.queueSlideAnim > 0.01) {
            this.engine.queueSlideAnim += (0 - this.engine.queueSlideAnim) * 0.15;
        } else {
            this.engine.queueSlideAnim = 0;
        }
        let p1Direction = (this.engine.myRole === "p2") ? "up" : "down";
        let p2Direction = (this.engine.myRole === "p2") ? "down" : "up";

        this.engine.gridPlayer1.drawQueue(
            ctx, this.engine.p2ActionQueue, GameConfig.BPM_QUEUE_SIZE, this.engine.p2.color, 
            "left", this.engine.queueSlideAnim, p1Direction, GameConfig.BPM_QUEUE_DETAILED
        );
        this.engine.gridPlayer2.drawQueue(
            ctx, this.engine.p1ActionQueue, GameConfig.BPM_QUEUE_SIZE, this.engine.p1.color, 
            "left", this.engine.queueSlideAnim, p2Direction, GameConfig.BPM_QUEUE_DETAILED
        );
    }

    /**
     * Dessine les indicateurs lumineux de rythme du mode BPM
     * @param {CanvasRenderingContext2D} ctx - Contexte graphique du canvas
     */
    drawBpmUI(ctx) {
        ctx.save();
        const lightSize = 14;
        const spacing = 40;
        const startX = (this.canvas.width / 2) - spacing;
        const startY = 40;
        const activeLights = this.engine.bpmBeat === 0 ? 3 : this.engine.bpmBeat;

        // Rail du rythme
        ctx.beginPath();
        ctx.roundRect(startX - 42, startY - 26, spacing * 2 + 84, 52, [8, 22]);
        ctx.fillStyle = ThemeColors.SURFACE;
        ctx.fill();
        ctx.strokeStyle = ThemeColors.SURFACE_BORDER;
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
            const x = startX + (i * spacing) - lightSize;
            const y = startY - lightSize;
            const isLast = (i === 2);
            const color = isLast ? ThemeColors.P2 : ThemeColors.P1;

            ctx.beginPath();
            ctx.roundRect(x, y, lightSize * 2, lightSize * 2, [3, 9]);

            if (i < activeLights) {
                ctx.fillStyle = color;
                ctx.shadowColor = color;
                ctx.shadowBlur = isLast ? 26 : 18;
                ctx.fill();
                ctx.shadowBlur = 0;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
            } else {
                ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
                ctx.fill();
                ctx.strokeStyle = color;
                ctx.globalAlpha = 0.45;
            }
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        if (window.highlightBpmQueue) {
            ctx.strokeStyle = ThemeColors.HIGHLIGHT;
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 6]);
            ctx.lineDashOffset = -(Date.now() / 60);
            ctx.globalAlpha = 0.5 + Math.abs(Math.sin(Date.now() / 250)) * 0.5; // Clignotement

            const targetGrid = this.engine.gridPlayer2;
            const dims = targetGrid.getQueueDimensions(ctx.canvas.height, GameConfig.BPM_QUEUE_SIZE);
            const qX = targetGrid.x - dims.boxWidth - 20;
            const qY = targetGrid.y;
            const totalHighlightHeight = (GameConfig.BPM_QUEUE_SIZE - 1) * dims.slotHeight + dims.boxHeight;
            ctx.beginPath();
            ctx.roundRect(qX - 6, qY - 6, dims.boxWidth + 12, totalHighlightHeight + 12, 8);
            ctx.stroke();
        }
        ctx.restore();
    }
}
