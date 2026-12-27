import * as UI from '../ui/ui.js';
import { GameConfig, updateConfig } from '../core/config.js';
import { GamePresets } from '../data/presets.js';
import { TUTORIAL_MAP } from '../data/maps.js';

/**
 * Combat d'entraînement lancé à la fin de chaque tutoriel : règles, carte et délai après le dernier message.
 * La carte reste celle du tutoriel pour ne pas dépayser le joueur (et pour les revanches).
 */
const PRACTICE = {
    tutorial:     { preset: GamePresets.classique,   map: TUTORIAL_MAP, delay: 4000 },
    tutorial_bpm: { preset: GamePresets.bpmTutoriel, map: TUTORIAL_MAP, delay: 3000 }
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

    /** Vrai pendant l'introduction : un clic n'importe où affiche le message suivant */
    get inIntro() {
        return this.engine.gameMode === this.mode && this.step < (this.mode === "tutorial_bpm" ? 22 : 9);
    }

    /**
     * Rend l'énergie d'une attaque qui ne correspond pas à la consigne (rien pour les autres actions)
     * @param {Object} action : Action jouée
     */
    refund(action) {
        if (action.type === "attaque_normale") this.engine.p1.energy += GameConfig.COST_NORMAL_ATTACK;
        if (action.type === "attaque_special") this.engine.p1.energy += GameConfig.COST_SPECIAL_ATTACK;
    }

    /**
     * Fait défiler les étapes d'introduction textuelles au clic
     */
    advanceClick() {
        if (!this.inIntro) return;
        this.step++;
        if (!this.inIntro) {
            this.engine.setAction(null);
            UI.resetActionButtons();
        }
        UI.updateTutorialStep(this.step, this.engine.p1.energy, false);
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
                    this.refund(p1Action);
                }
            } else {
                this.fail = true;
                this.refund(p1Action);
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
                this.refund(p1Action); return false;
            },
            12: () => p1Action.type === "recharge",
            13: () => {
                if (p1Action.type === "attaque_normale" && p1Action.col === p2.col && p1Action.row === p2.row) return true;
                this.refund(p1Action); return false;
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
                this.refund(p1Action); return false;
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
}
