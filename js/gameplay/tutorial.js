import * as UI from '../ui/ui.js';
import { updateConfig } from '../core/config.js';
import { onInputDeviceChange } from '../core/inputDevice.js';
import { markLessonDone } from '../core/tutorialProgress.js';
import { LESSONS, getDamageOnOpponent } from '../data/lessons.js';

/** Pause après une étape réussie : le temps de voir le résultat de l'action (ms) */
const SUCCESS_DELAY = 1100;

/**
 * Déroule une leçon (js/data/lessons.js) : consigne → action du joueur → validation → étape suivante.
 * Une action qui ne correspond pas à la consigne est refusée sans jouer le tour : se tromper ne coûte rien.
 */
export default class TutorialManager {
    /**
     * Initialise le gestionnaire de tutoriel
     * @param {GameEngine} engine : Instance du moteur de jeu
     */
    constructor(engine) {
        this.engine = engine;
        this.lesson = null;        // null = pas de leçon en cours
        this.index = 0;
        this.state = "play";       // "play", ou "success" pendant la pause entre deux étapes
        this.failing = false;      // Dernière tentative ratée : la consigne devient une aide
        this.allowed = null;       // Actions utilisables (null = toutes, hors tutoriel)
        this.timer = null;
        onInputDeviceChange(() => this.render());
    }

    /** Étape en cours (null hors tutoriel) */
    get step() { return this.lesson ? this.lesson.steps[this.index] : null; }

    /** Vrai pendant un simple message : un appui n'importe où passe à la suite */
    get inIntro() { return this.state === "play" && !!this.step?.info && this.engine.gameState === "playing"; }

    /** Cases à montrer sur le terrain (voir js/render/tutorialOverlay.js) */
    get marks() {
        const { step, engine } = this;
        const action = engine.actionActuelle;
        if (!step || this.state !== "play" || !action || action === "recharge") return null;
        if (action === "mouvement" || action === "parade") return step.marks ? { grid: engine.gridPlayer1, cells: step.marks(engine) } : null;
        return step.free || step.feint ? null : { grid: engine.gridPlayer2, cells: [{ col: engine.p2.col, row: engine.p2.row }] };
    }

    /**
     * Démarre une leçon
     * @param {string} id : Identifiant de la leçon
     */
    start(id) {
        this.lesson = LESSONS.find(lesson => lesson.id === id) || LESSONS[0];
        if (this.lesson.specials) this.engine.p1.specialAttacks = this.lesson.specials;
        this.engine.p2.energy = 99;   // Ses attaques sont écrites dans les leçons : jamais bloquées par l'énergie
        this.goTo(0);
    }

    /** Abandonne la leçon en cours (sans effet hors tutoriel) */
    stop() {
        clearTimeout(this.timer);
        this.lesson = null;
        this.allowed = null;
        UI.hideTutorial();
    }

    /**
     * Passe à une étape, ou au bilan après la dernière
     * @param {number} index : Numéro de l'étape
     */
    goTo(index) {
        if (index >= this.lesson.steps.length) {
            this.finish();
            return;
        }
        this.index = index;
        this.state = "play";
        this.failing = false;
        this.allowed = new Set(this.step.actions || []);
        this.step.setup?.(this.engine);
        this.engine.setAction(null);
        UI.resetActionButtons();
        this.render();
    }

    /** Étape réussie : félicite le joueur, puis passe à la suivante */
    succeed() {
        this.state = "success";
        this.allowed = new Set();
        this.engine.audio.play("success");
        this.render();
        this.timer = setTimeout(() => this.goTo(this.index + 1), SUCCESS_DELAY);
    }

    /** Fin de la leçon : bilan, puis leçon suivante ou combat d'entraînement */
    finish() {
        const next = LESSONS[LESSONS.indexOf(this.lesson) + 1];
        markLessonDone(this.lesson.id);
        this.engine.clock.stop();
        this.engine.gameState = "end";
        UI.hideTutorial();
        UI.showLessonEnd(this.lesson.id, {
            onNext: next && (() => this.engine.startLesson(next.id)),
            onPractice: () => this.startPractice()
        });
    }

    /** Combat contre l'IA avec les règles et la carte de la leçon (le joueur retrouve ses propres attaques) */
    startPractice() {
        const { rules, map } = this.lesson.practice;
        updateConfig(rules);
        this.engine.resetGame();
        this.engine.startGame("ai", "p1", { map });
    }

    /** Passe un message d'information */
    advanceClick() {
        if (this.inIntro) this.goTo(this.index + 1);
    }

    /**
     * Indique si un bouton d'action est utilisable à cette étape
     * @param {string} action : Bouton d'action
     * @return {boolean} Vrai si le joueur peut le choisir
     */
    canUse(action) { return !this.allowed || this.allowed.has(action); }

    /**
     * Suit le choix d'un bouton d'action (sans effet hors tutoriel)
     * @param {string|null} action : Action choisie (null = aucune)
     */
    onAction(action) {
        if (action) this.failing = false;
        this.render();
    }

    /**
     * Vérifie l'action choisie avant de jouer le tour
     * @param {Object} action : Action du joueur
     * @return {boolean} Faux si elle ne suit pas la consigne : le tour n'est pas joué et le joueur peut réessayer
     */
    accept(action) {
        if (this.state !== "play") return false;
        const ok = this.step.accept
            ? this.step.accept(this.engine, action)
            : !action.type.startsWith("attaque") || getDamageOnOpponent(this.engine, action) > 0;
        if (ok) this.failing = false;
        else this.miss();
        return ok;
    }

    /**
     * Mode BPM : vérifie une action choisie mais pas validée au BOOM. Une attaque sans case visée est ignorée
     * (le joueur a juste été trop lent), sauf dans les étapes qui permettent la feinte.
     * @param {Object} action : Action (voir Combat.buildUnconfirmedAction)
     * @return {boolean} Vrai si elle est jouée
     */
    acceptUnconfirmed(action) {
        return (!action.feint || !!this.step?.feint) && this.accept(action);
    }

    /** Case impossible ou mauvaise cible : affiche l'aide de l'étape (sans effet hors tutoriel) */
    miss() {
        if (!this.step || this.state !== "play") return;
        this.failing = true;
        this.render();
        UI.shakeTutorial();
    }

    /**
     * Action de l'adversaire pour ce tour
     * @param {Object} action : Action du joueur
     * @return {Object} Action
     */
    getOpponentAction(action) {
        return this.step.opponent?.(this.engine, action) || { type: "none" };
    }

    /**
     * Vérifie à la fin de chaque tour si l'étape est réussie
     * @param {Object} action : Action réellement jouée par le joueur (en mode BPM, "none" si le BOOM est passé sans action)
     */
    verifyTurn(action) {
        if (!this.step || this.step.info || this.state !== "play") return;
        const { step, engine } = this;
        if (step.done ? step.done(engine, action) : action.type !== "none") {
            this.succeed();
        } else if (step.failed?.(engine, action)) {
            step.setup?.(engine);
            this.miss();
        } else {
            this.render();
        }
    }

    /** Met à jour la consigne et les mises en avant (sans effet hors tutoriel) */
    render() {
        if (!this.step || this.engine.gameState === "end") return;
        const { step, engine, state } = this;
        const play = state === "play";
        const selected = engine.actionActuelle;
        const waiting = play && !!engine.currentP1Action;   // Mode BPM : action prête, en attente du BOOM
        const suggested = step.suggest ? step.suggest(engine) : step.actions?.[0];
        UI.showTutorial({
            key: `tut_${this.lesson.id}_${step.id}`,
            phase: !play ? "success" : waiting ? "wait" : this.failing ? "fail" : selected && !step.free ? "aim" : "",
            action: selected,
            index: this.index,
            total: this.lesson.steps.length,
            info: play && !!step.info,
            button: play && !waiting && !selected ? suggested : null,
            hud: play ? step.hud : null
        });
    }
}
