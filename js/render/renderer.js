import { GameConfig, ThemeColors } from '../core/config.js';
import SkyBackground from './background.js';
import { drawQueue, getQueueDimensions, getQueuePosition } from './queue.js';
import { computeLayout, LAYOUT } from './layout.js';
import { drawMetronome, METRONOME_THICKNESS } from './metronome.js';
import Camera from './camera.js';
import { formatBpm } from '../core/tempo.js';
import HudSpace from './hudSpace.js';
import { getCameraFocus, drawHighlight } from './tutorialOverlay.js';
import { updateHUD } from '../ui/hud.js';
import { frameEase } from './easing.js';
import { effects } from './effects.js';
import { onSpritesReady } from './sprites.js';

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
        this.metronomeScale = 1;
        this.camera = new Camera();

        this.hud = new HudSpace();

        // Un redimensionnement envoie des dizaines d'événements : on n'en traite qu'un par image, au début de gameLoop
        this.needsResize = false;
        window.addEventListener("resize", () => { this.needsResize = true; });
        this.resizeCanvas();

        // On replace les îles quand le HUD change de taille
        this.hud.onResize(() => this.layoutGrids());

        // Boucle de rendu
        this.lastFrame = performance.now();
        this.gameLoop = this.gameLoop.bind(this);
        requestAnimationFrame(this.gameLoop);

        // Dès que l'écran titre est au repos (Safari n'a pas requestIdleCallback)
        const whenIdle = window.requestIdleCallback || (callback => setTimeout(callback, 300));
        onSpritesReady(() => whenIdle(() => this.warmUp()));
    }

    /**
     * Dessine les îles une fois derrière le menu : le navigateur prépare les sprites à l'avance,
     * au lieu de bloquer la première image de la partie
     */
    warmUp() {
        if (this.engine.gameState !== "menu") return;
        const { p1, p2, gridPlayer1, gridPlayer2 } = this.engine;
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        gridPlayer1.draw(this.ctx, [p1]);
        gridPlayer2.draw(this.ctx, [p2]);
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
     * Zone de l'écran non couverte par le HUD (cadrage de la caméra)
     * @return {{left: number, right: number, top: number, bottom: number}} Rectangle libre
     */
    getFreeView() {
        if (!this.freeView) {
            const hud = this.hud.measure(this.width, this.height);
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
            hud: this.hud.measure(this.width, this.height),
            options: { bpm: GameConfig.MODE_BPM, queueSize: GameConfig.BPM_QUEUE_SIZE }
        });
        this.layoutMode = layout.mode;
        this.metronomeScale = layout.metronomeScale;
        this.freeView = null;
        Object.assign(mine, layout.mine);
        Object.assign(opponent, layout.opponent);
    }

    /**
     * Position du métronome (mode BPM) : entre les îles côte à côte, ou sur la roche de l'île adverse si elles sont empilées
     * @return {{x: number, y: number}} Centre du métronome
     */
    getMetronomeCenter() {
        const { mine, opponent } = this.getGrids();
        const bm = mine.getBounds(), bo = opponent.getBounds();
        if (this.layoutMode === "side") {
            // Entre l'île du joueur et la file d'attente (à gauche) de l'île adverse
            const q = GameConfig.BPM_QUEUE_SIZE;
            const oppLeft = q > 0 ? getQueuePosition(opponent, getQueueDimensions(opponent, this.height, q), "left", q).x : bo.left;
            return { x: (bm.right + oppLeft) / 2, y: ((bm.groundTop + bm.ground) + (bo.groundTop + bo.ground)) / 4 };
        }
        return { x: (bo.left + bo.right) / 2, y: bo.ground + opponent.cellSize * 0.06 + METRONOME_THICKNESS * this.metronomeScale / 2 };
    }

    /**
     * Boucle principale de rendu appelée à chaque image
     */
    gameLoop() {
        requestAnimationFrame(this.gameLoop);
        const now = performance.now();
        const dt = Math.min(100, now - this.lastFrame);
        this.lastFrame = now;
        // Le menu principal est opaque : inutile de dessiner derrière
        if (this.engine.gameState === "menu") return;
        if (this.needsResize) this.resizeCanvas();
        this.engine.p1.update(dt);
        this.engine.p2.update(dt);

        const ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.sky.draw(ctx);

        // Caméra : cadrage demandé par le tutoriel, sinon vue normale
        const tutorial = this.engine.gameMode === "tutorial";
        const focus = tutorial && this.engine.gameState === "playing" ? getCameraFocus(this.engine) : null;
        this.camera.update(focus, this.getFreeView(), now);
        this.camera.apply(ctx, this.dpr);
        const shake = effects.getShake(dt);
        ctx.translate(shake.x, shake.y);

        // L'île la plus lointaine (en haut) d'abord
        const { mine, opponent } = this.getGrids();
        const playerOf = g => (g === this.engine.gridPlayer1 ? this.engine.p1 : this.engine.p2);
        opponent.draw(ctx, [playerOf(opponent)]);
        mine.draw(ctx, [playerOf(mine)]);
        effects.draw(ctx, dt);

        if (GameConfig.MODE_BPM) {
            drawMetronome(ctx, { ...this.getMetronomeCenter(), beat: this.engine.clock.beat, vertical: this.layoutMode === "side", scale: this.metronomeScale, label: formatBpm(GameConfig.BPM_TEMPO) });
        }

        if (GameConfig.BPM_QUEUE_SIZE > 0) this.drawQueues(ctx, dt);

        if (tutorial) drawHighlight(ctx, this.engine);

        updateHUD(this.engine.myRole, this.engine.p1, this.engine.p2, this.engine.isResolving, this.engine.tutorial.allowed);
    }

    /**
     * Dessine les files d'attente d'actions des deux joueurs
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {number} dt : Durée écoulée depuis la dernière image (ms)
     */
    drawQueues(ctx, dt) {
        const engine = this.engine;
        if (engine.queueSlideAnim > 0.01) {
            engine.queueSlideAnim *= 1 - frameEase(0.15, dt);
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
        // File rangée dans la colonne des panneaux de vie : fixe à l'écran comme eux, la caméra ne la déplace pas
        ctx.save();
        if (engine.gridPlayer1.queueSpot) ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        // Attaques à venir sur chaque île : celles de l'adversaire
        drawQueue(ctx, engine.gridPlayer1, engine.p2ActionQueue, {
            ...common, playerColor: engine.p2.color, direction: engine.myRole === "p2" ? "up" : "down"
        });
        drawQueue(ctx, engine.gridPlayer2, engine.p1ActionQueue, {
            ...common, playerColor: engine.p1.color, direction: engine.myRole === "p2" ? "down" : "up"
        });
        ctx.restore();
    }
}
