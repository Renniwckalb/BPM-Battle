import * as UI from '../ui/ui.js';
import { updateConfig, ThemeColors, GameConfig } from '../core/config.js';
import { GamePresets } from '../data/presets.js';
import { TUTORIAL_MAP } from '../data/maps.js';
import { getQueueDimensions, getQueuePosition } from '../render/queue.js';
import { METRONOME_LENGTH } from '../render/metronome.js';

/**
 * Combat d'entraînement lancé à la fin de chaque tutoriel : règles, carte et délai après le dernier message.
 * La carte reste celle du tutoriel pour ne pas dépayser le joueur (et pour les revanches).
 */
const PRACTICE = {
    tutorial:     { preset: GamePresets.classique,   map: TUTORIAL_MAP, delay: 4000 },
    tutorial_bpm: { preset: GamePresets.bpmTutoriel, map: TUTORIAL_MAP, delay: 3000 }
};

/**
 * Cadrage de la caméra par étape (voir getCameraFocus) : zooms ponctuels pour guider le regard,
 * retour à la vue d'ensemble quand le joueur doit voir les deux îles ou le HUD.
 *  avatar / island     : le joueur ou son île   (oppAvatar / oppIsland : l'adversaire)
 *  metronome           : le métronome du mode BPM
 *  oppQueue            : l'île adverse et la file d'attente des attaques qui la visent
 */
const CAMERA_STEPS = {
    2: "avatar", 3: "island", 4: "oppAvatar",
    9: "island", 11: "oppIsland", 13: "oppIsland",
    21: "metronome", 22: "island", 24: "oppQueue", 25: "oppQueue"
};

export default class TutorialManager {
    /**
     * Initialise le gestionnaire de tutoriel
     * @param {GameEngine} engine : Instance du moteur de jeu
     */
    constructor(engine) {
        this.engine = engine;
        this.step = 0;
        this.fail = false;
        this.validTarget = false;
    }

    /**
     * Démarre le tutoriel choisi et affiche la première instruction
     * @param {string} mode : Mode de tutoriel ("tutorial" ou "tutorial_bpm")
     */
    start(mode) {
        this.mode = mode;
        this.step = (mode === "tutorial_bpm") ? 20 : 1; // 20 pour le tuto BPM
        this.fail = false;
        this.validTarget = false;
        this.engine.p1Action = null;
        this.engine.p2.hp = 99;
        UI.DOM.tutorialBox.hidden = false;
        UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
    }

    /**
     * Fait défiler les étapes d'introduction textuelles au clic
     */
    advanceClick() {
        if (this.mode === "tutorial_bpm") {
            if (this.step < 21) {
                this.step++;
                UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
            } else if (this.step === 21) {
                this.step++;
                this.engine.setAction(null);
                UI.resetActionButtons();
                UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
            }
        } else {
            // Tuto classique
            if (this.step < 8) {
                this.step++;
                UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
            } else if (this.step === 8) {
                this.step++;
                this.engine.setAction(null);
                UI.resetActionButtons();
                UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
            }
        }
    }

    /**
     * Intercepte l'action du joueur pour scripter la réaction de l'IA durant le tutoriel
     * @param {Object} myActionChoice : Action choisie par le joueur
     */
    interceptAction(myActionChoice) {
        this.engine.p1Action = myActionChoice;
        this.validTarget = false;
    
        if (this.mode === "tutorial_bpm") {
            if (this.step === 24 && myActionChoice.type === "attaque_normale") {
                if (myActionChoice.col === this.engine.p2.col && myActionChoice.row === this.engine.p2.row) {
                    this.validTarget = true;
                }
            }
            this.engine.p2Action = { type: "recharge" }; 
            return;
        }
        
        // L'ia esquive à l'etape 11
        if (this.step === 11 && myActionChoice.type === "attaque_normale") {
            if (myActionChoice.col === this.engine.p2.col && myActionChoice.row === this.engine.p2.row) {
                this.validTarget = true; 
                let dodgeCol = 2; 
                let dodgeRow = 2;
                this.engine.p2Action = { type: "mouvement", col: dodgeCol, row: dodgeRow };
            } else {
                this.engine.p2Action = { type: "recharge" }; 
            }
        } else {
            this.engine.p2Action = { type: "recharge" }; 
        }
    }

    /**
     * Vérifie si l'action exécutée correspond à la consigne de l'étape actuelle
     * @param {Object} [playedAction] : Action réellement résolue ce tour pour le joueur 1.
     *  En mode BPM, un tour est résolu à chaque "boom", même sans action : on ne doit pas
     *  revalider l'ancienne action (this.engine.p1Action) à chaque battement.
     */
    verifyTurn(playedAction) {
        let p1Action = playedAction || { type: "none" };
        let p1 = this.engine.p1;
        let p2 = this.engine.p2;

        if (this.mode === "tutorial_bpm") {
            this.verifyBpmTurn(p1Action, p1, p2);
        } else {
            this.verifyClassicTurn(p1Action, p1, p2);
        }
    }

    /**
     * Valide la progression des étapes spécifiques au tutoriel BPM
     * @param {Object} p1Action : Action du joueur 1
     * @param {Player} p1 : Joueur 1
     * @param {Player} p2 : Joueur 2 (IA)
     */
    verifyBpmTurn(p1Action, p1, p2) {
        if (this.step < 22 || this.step > 25) return;

        // Étape 25 : on attend que l'attaque mise en file touche l'IA, que le joueur agisse ou non
        if (this.step === 25) {
            if (p2.hp < 99) {
                window.highlightBpmQueue = false;
                this.step = 26;
                this.fail = false;
                UI.updateTutorialStep(this.step, p1.energy, false);
                this.launchPractice();
            }
            return;
        }

        // Battement sans action du joueur : la consigne reste affichée telle quelle
        if (p1Action.type === "none") return;

        this.fail = false;
        if (this.step === 22) {
            if (p1Action.type === "mouvement") this.step++;
            else this.fail = true;
        }
        else if (this.step === 23) {
            if (p1Action.type === "recharge") this.step++;
            else this.fail = true;
        }
        else if (this.step === 24) {
            if (p1Action.type === "attaque_normale") {
                if (this.validTarget) {
                    this.step = 25;
                    this.fail = false;
                } else { 
                    this.fail = true; 
                    p1.energy++; 
                } 
            } else {
                this.fail = true;
            }
        }
        UI.updateTutorialStep(this.step, p1.energy, this.fail);
    }

    /**
     * Valide la progression des étapes spécifiques au tutoriel classique
     * @param {Object} p1Action : Action du joueur 1
     * @param {Player} p1 : Joueur 1
     * @param {Player} p2 : Joueur 2 (IA)
     */
    verifyClassicTurn(p1Action, p1, p2) {
        // Hors des étapes jouables (fin du tutoriel en cours) : rien à valider
        if (this.step < 9 || this.step > 14) return;
        let previousFail = this.fail;
        this.fail = false;

        // Dictionnaire des conditions de reussite
        const stepsConfig = {
            9: () => p1Action.type === "mouvement",
            10: () => p1Action.type === "recharge",
            11: () => {
                if (p1Action.type === "attaque_normale" && this.validTarget) return true;
                p1.energy++; return false;
            },
            12: () => p1Action.type === "recharge",
            13: () => {
                if (p1Action.type === "attaque_normale" && p1Action.col === p2.col && p1Action.row === p2.row) return true;
                p1.energy++; return false;
            },
            14: () => {
                if (p1Action.type === "attaque_special") {
                    this.launchPractice();
                    return true;
                }
                if (p1Action.type === "recharge") {
                    this.fail = previousFail;
                    return null;
                }
                p1.energy += 3; return false;
            }
        };

        // Exécution d'etape
        if (stepsConfig[this.step]) {
            const result = stepsConfig[this.step]();
            if (result === true) {
                this.step++;
                if (this.step === 15) this.fail = false; // Transition final
            } else if (result === false) {
                this.fail = true;
            }
        } else {
            this.fail = true;
        }

        UI.updateTutorialStep(this.step, p1.energy, this.fail);
    }

    /**
     * Termine le tutoriel : après un court délai (lecture du dernier message), lance le combat
     * d'entraînement contre l'IA défini dans PRACTICE pour le mode en cours
     */
    launchPractice() {
        const { preset, map, delay } = PRACTICE[this.mode];
        setTimeout(() => {
            UI.DOM.tutorialBox.hidden = true;
            updateConfig(preset);
            this.engine.resetGame();
            this.engine.startGame("ai", "p1", { map });
        }, delay);
    }

    /**
     * Zone du monde que la caméra doit cadrer à l'étape actuelle
     * @return {{left: number, right: number, top: number, bottom: number}|null} Zone (null = vue d'ensemble)
     */
    getCameraFocus() {
        const { gridPlayer1: g1, gridPlayer2: g2, p1, p2, renderer } = this.engine;
        const island = g => {
            const b = g.getBounds();
            return { left: b.left, right: b.right, top: b.groundTop - g.cellSize * 0.6, bottom: b.ground + g.cellSize * 0.25 };
        };
        switch (CAMERA_STEPS[this.step]) {
            case "avatar": return avatarRect(g1, p1, 0.9);
            case "oppAvatar": return avatarRect(g2, p2, 0.9);
            case "island": return island(g1);
            case "oppIsland": return island(g2);
            case "metronome": {
                const c = renderer.getMetronomeCenter(), r = METRONOME_LENGTH * 0.75;
                return { left: c.x - r, right: c.x + r, top: c.y - r, bottom: c.y + r };
            }
            case "oppQueue": {
                const rect = island(g2), size = GameConfig.BPM_QUEUE_SIZE;
                if (size > 0) rect.left = Math.min(rect.left, getQueuePosition(g2, getQueueDimensions(g2, renderer.height, size), "left").x);
                return rect;
            }
            default: return null;
        }
    }

    /**
     * Dessine un cadre ou cercle animé autour des éléments présentés sur le canvas.
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     */
    drawHighlight(ctx) {
        if (this.step < 2 || this.step > 4) return;
        const { gridPlayer1: g1, gridPlayer2: g2, p1, p2 } = this.engine;
        ctx.save();
        ctx.strokeStyle = ThemeColors.HIGHLIGHT;
        ctx.lineWidth = 3;
        ctx.setLineDash([15, 10]);
        ctx.lineDashOffset = -(Date.now() / 100);
        ctx.beginPath();
        if (this.step === 3) {
            const pad = g1.cellSize * 0.15;
            const b = g1.getBounds();
            ctx.roundRect(b.left - pad, b.groundTop - pad, b.right - b.left + pad * 2, b.ground - b.groundTop + pad * 2, 10);
        } else {
            const r = avatarRect(this.step === 2 ? g1 : g2, this.step === 2 ? p1 : p2, 0.42);
            ctx.ellipse((r.left + r.right) / 2, (r.top + r.bottom) / 2, (r.right - r.left) / 2, (r.bottom - r.top) / 2, 0, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
    }
}

/**
 * Rectangle autour d'un avatar (centré un peu au-dessus de sa case)
 * @param {Grid} grid : Grille de l'avatar
 * @param {Player} player : Joueur
 * @param {number} half : Demi-largeur en cases (la hauteur suit : 0,86 x)
 * @return {{left: number, right: number, top: number, bottom: number}} Rectangle
 */
function avatarRect(grid, player, half) {
    const p = grid.getCellCenter(player.visualCol, player.visualRow, player.visualLevel || 1);
    const cs = grid.cellSize, cy = p.y - cs * 0.18;
    return { left: p.x - cs * half, right: p.x + cs * half, top: cy - cs * half * 0.86, bottom: cy + cs * half * 0.86 };
}
