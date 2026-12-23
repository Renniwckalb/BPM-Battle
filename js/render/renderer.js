import { GameConfig, ThemeColors } from '../core/config.js';
import SkyBackground from './background.js';
import { drawQueue, getQueueDimensions, getQueuePosition } from './queue.js';
import { computeLayout, LAYOUT } from './layout.js';
import { drawMetronome, METRONOME } from './metronome.js';
import Camera from './camera.js';
import { formatBpm } from '../core/tempo.js';
import * as UI from '../ui/ui.js';

/**
 * Crée un élément invisible placé sous l'encoche de l'écran (safe-area) pour en mesurer la hauteur
 * @return {HTMLElement} Sonde (offsetTop = hauteur de l'encoche)
 */
function createSafeAreaProbe() {
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;left:0;top:env(safe-area-inset-top, 0px);width:0;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    return probe;
}

export default class Renderer {
    /**
     * Initialise le moteur de rendu et lance la boucle d'affichage
     * @param {GameEngine} engine - Instance du moteur de jeu
     */
    constructor(engine) {
        this.engine = engine;
        this.canvas = document.getElementById("gameCanvas");
        this.ctx = this.canvas.getContext("2d");
        this.sky = new SkyBackground();
        this.width = 0;
        this.height = 0;
        this.dpr = 1;
        this.layoutMode = "stack";
        this.camera = new Camera();

        // Éléments du HUD HTML autour desquels les îles sont placées
        this.hud = {
            bar: document.getElementById("ui-container"),
            stats: ["stats-p1", "stats-p2"].map(id => document.getElementById(id)).filter(Boolean),
            tutorialBox: document.getElementById("tutorial-box"),
            safeArea: createSafeAreaProbe()
        };

        // Un redimensionnement envoie des dizaines d'événements : on n'en traite qu'un par image, au début de gameLoop
        this.needsResize = false;
        window.addEventListener("resize", () => { this.needsResize = true; });
        this.resizeCanvas();

        // On replace les îles quand le HUD change de taille (boîte du tutoriel qui apparaît,
        // texte plus long, barre d'actions ou panneaux de vie qui changent de format)
        const observer = new ResizeObserver(() => this.layoutGrids());
        [this.hud.bar, this.hud.tutorialBox, ...this.hud.stats].forEach(el => el && observer.observe(el));

        // Boucle de rendu
        this.gameLoop = this.gameLoop.bind(this);
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Redimensionne le canvas (en tenant compte de la densité de pixels) et recalcule la position des grilles
     */
    resizeCanvas() {
        this.needsResize = false;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
        this.canvas.style.width = this.width + "px";
        this.canvas.style.height = this.height + "px";
        ThemeColors.clearCache();
        this.sky.resize(this.width, this.height, this.dpr);
        this.layoutGrids();
    }

    /**
     * Grille du joueur local et grille adverse
     * @return {{mine: Grid, opponent: Grid}} Les deux grilles
     */
    getGrids() {
        const p2 = this.engine.myRole === "p2";
        return {
            mine: p2 ? this.engine.gridPlayer2 : this.engine.gridPlayer1,
            opponent: p2 ? this.engine.gridPlayer1 : this.engine.gridPlayer2
        };
    }

    /**
     * Mesure l'espace occupé par le HUD HTML (en pixels CSS)
     * @return {{top: number, bottom: number, right: number}} Première et dernière lignes libres, largeur réservée à droite
     */
    measureHud() {
        const { bar, stats, tutorialBox, safeArea } = this.hud;
        const { MARGIN, SPACING } = LAYOUT;
        const H = this.height, W = this.width;

        // Haut : encoche de l'écran, ou dessous de la boîte du tutoriel (offsetTop ignore son animation d'entrée)
        let top = Math.max(MARGIN, safeArea.offsetTop);
        if (tutorialBox && !tutorialBox.hidden) top = Math.max(top, tutorialBox.offsetTop + tutorialBox.offsetHeight + SPACING);

        // Bas : juste au-dessus de la barre d'actions
        const bottom = bar && bar.offsetHeight ? bar.offsetTop - SPACING : H - 150;

        // Droite : colonne des panneaux de vie
        const lefts = stats.filter(el => el.offsetWidth).map(el => el.getBoundingClientRect().left);
        const right = lefts.length ? Math.max(0, W - Math.min(...lefts) + SPACING - MARGIN) : 0;

        return { top, bottom, right };
    }

    /**
     * Zone de l'écran non couverte par le HUD (cadrage de la caméra)
     * @return {{left: number, right: number, top: number, bottom: number}} Rectangle libre
     */
    getFreeView() {
        if (!this.freeView) {
            const hud = this.measureHud();
            this.freeView = { left: LAYOUT.MARGIN, right: this.width - LAYOUT.MARGIN - hud.right, top: hud.top, bottom: hud.bottom };
        }
        return this.freeView;
    }

    /**
     * Calcule la taille et la position des deux îles (voir js/render/layout.js)
     */
    layoutGrids() {
        const { mine, opponent } = this.getGrids();
        const layout = computeLayout({
            width: this.width,
            height: this.height,
            mine: mine.getExtentUnits(),
            opponent: opponent.getExtentUnits(),
            cols: Math.max(mine.cols, opponent.cols),
            hud: this.measureHud(),
            options: { bpm: GameConfig.MODE_BPM, queueSize: GameConfig.BPM_QUEUE_SIZE }
        });
        this.layoutMode = layout.mode;
        this.freeView = null;
        Object.assign(mine, layout.mine);
        Object.assign(opponent, layout.opponent);
    }

    /**
     * Position du métronome (mode BPM) : dans l'espace libre entre les deux îles
     * @return {{x: number, y: number}} Centre du métronome
     */
    getMetronomeCenter() {
        const { mine, opponent } = this.getGrids();
        const bm = mine.getBounds(), bo = opponent.getBounds();
        if (this.layoutMode === "side") {
            // Entre l'île du joueur et la file d'attente (à gauche) de l'île adverse
            const q = GameConfig.BPM_QUEUE_SIZE;
            const oppLeft = q > 0 ? getQueuePosition(opponent, getQueueDimensions(opponent, this.height, q), "left").x : bo.left;
            return { x: (bm.right + oppLeft) / 2, y: ((bm.groundTop + bm.ground) + (bo.groundTop + bo.ground)) / 4 };
        }
        // Planche + étiquette centrées dans l'espace libre : la planche remonte de la moitié de l'étiquette
        return { x: this.width / 2, y: (bo.bottom + bm.top) / 2 - METRONOME.LABEL / 2 };
    }

    /**
     * Boucle principale de rendu appelée à chaque image
     */
    gameLoop() {
        if (this.needsResize) this.resizeCanvas();
        const ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.sky.draw(ctx);

        // Caméra : cadrage demandé par le tutoriel, sinon vue normale
        const tutorial = this.engine.gameMode && this.engine.gameMode.startsWith("tutorial");
        const focus = tutorial && this.engine.gameState === "playing" ? this.engine.tutorial.getCameraFocus() : null;
        this.camera.update(focus, this.getFreeView(), performance.now());
        this.camera.apply(ctx, this.dpr);

        // L'île la plus lointaine (en haut) d'abord
        const { mine, opponent } = this.getGrids();
        const playerOf = g => (g === this.engine.gridPlayer1 ? this.engine.p1 : this.engine.p2);
        opponent.draw(ctx, [playerOf(opponent)]);
        mine.draw(ctx, [playerOf(mine)]);

        if (tutorial) this.engine.tutorial.drawHighlight(ctx);

        if (GameConfig.MODE_BPM && this.engine.gameMode !== "tutorial") {
            drawMetronome(ctx, { ...this.getMetronomeCenter(), beat: this.engine.clock.beat, vertical: this.layoutMode === "side", label: formatBpm(GameConfig.BPM_TEMPO) });
        }

        if (GameConfig.BPM_QUEUE_SIZE > 0 && this.engine.gameMode !== "tutorial") {
            this.drawQueues(ctx);
        }

        UI.updateHUD(this.engine.myRole, this.engine.p1, this.engine.p2, this.engine.isResolving);
        requestAnimationFrame(this.gameLoop);
    }

    /**
     * Dessine les files d'attente d'actions des deux joueurs
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     */
    drawQueues(ctx) {
        const engine = this.engine;
        if (engine.queueSlideAnim > 0.01) {
            engine.queueSlideAnim += (0 - engine.queueSlideAnim) * 0.15;
        } else {
            engine.queueSlideAnim = 0;
        }
        const common = {
            queueSize: GameConfig.BPM_QUEUE_SIZE,
            side: "left",
            slideAnim: engine.queueSlideAnim,
            showMiniGrid: GameConfig.BPM_QUEUE_DETAILED,
            viewHeight: this.height
        };
        // Attaques à venir sur chaque île : celles de l'adversaire
        drawQueue(ctx, engine.gridPlayer1, engine.p2ActionQueue, {
            ...common, playerColor: engine.p2.color, direction: engine.myRole === "p2" ? "up" : "down"
        });
        drawQueue(ctx, engine.gridPlayer2, engine.p1ActionQueue, {
            ...common, playerColor: engine.p1.color, direction: engine.myRole === "p2" ? "down" : "up"
        });
        if (window.highlightBpmQueue) this.drawQueueHighlight(ctx, engine.gridPlayer2);
    }

    /**
     * Cadre pointillé animé autour d'une file d'attente (tutoriel BPM)
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {Grid} grid : Grille dont la file est mise en évidence
     */
    drawQueueHighlight(ctx, grid) {
        const size = GameConfig.BPM_QUEUE_SIZE;
        const dims = getQueueDimensions(grid, this.height, size);
        const pos = getQueuePosition(grid, dims, "left");
        const totalHeight = (size - 1) * dims.slotHeight + dims.boxHeight;
        ctx.save();
        ctx.strokeStyle = ThemeColors.HIGHLIGHT;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = -(Date.now() / 60);
        ctx.globalAlpha = 0.5 + Math.abs(Math.sin(Date.now() / 250)) * 0.5;
        ctx.beginPath();
        ctx.roundRect(pos.x - 10, pos.y - 10, dims.boxWidth + 20, totalHeight + 20, 8);
        ctx.stroke();
        ctx.restore();
    }
}
