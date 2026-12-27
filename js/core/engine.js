import Grid from '../entities/grid.js';
import Player from '../entities/player.js';
import * as Combat from '../gameplay/combat.js';
import * as UI from '../ui/ui.js';
import Renderer from '../render/renderer.js';
import * as Network from '../systems/network.js';
import TurnSync from '../systems/turnSync.js';
import BpmClock from '../systems/bpmClock.js';
import TutorialManager from '../gameplay/tutorial.js';
import { GameConfig, updateConfig, ThemeColors } from './config.js';
import AudioManager from '../systems/audio.js';
import { LayoutPresets, MODE_MAPS } from '../data/maps.js';
import { SpecialRules } from '../gameplay/rules.js';
import { loadProfile } from './profile.js';

/**
 * Met en pause l'exécution pendant une durée donnée
 * @param {number} ms : Durée en millisecondes
 * @return {Promise<void>} Promesse résolue après le délai
 */
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Vérifie une action reçue du réseau : un message mal formé bloquerait le tour
 * @param {Object} action : Action reçue
 * @return {boolean} Vrai si l'action peut être jouée
 */
function isValidAction(action) {
    if (!action) return false;
    if (action.type === "none" || action.type === "recharge") return true;
    return ["mouvement", "attaque_normale", "attaque_special"].includes(action.type)
        && Number.isInteger(action.col) && Number.isInteger(action.row);
}

export default class GameEngine {
    /**
     * Initialise l'état du jeu, les entités et les sous-systèmes
     */
    constructor() {
        // État du jeu
        this.gameState = "menu";
        this.gameMode = null;
        this.actionActuelle = null;
        this.isResolving = false;
        
        // Tours
        this.sync = new TurnSync();
        this.turnSession = 0;      // Change à chaque réinitialisation : annule la fin des tours en cours
        
        // Réseau
        this.myRole = null;
        this.localRematchReady = false;
        this.remoteRematchReady = false;
        
        // Entités (mapId = carte de la partie en cours ; null = carte des règles)
        this.mapId = null;
        const layout = this.currentLayout;
        this.gridPlayer1 = new Grid(0, 0, 0, ThemeColors.GRID_P1, layout);
        this.gridPlayer2 = new Grid(0, 0, 0, ThemeColors.GRID_P2, layout);

        let startCol = Math.floor(this.gridPlayer1.cols / 2);
        let startRow = Math.floor(this.gridPlayer1.rows / 2);
        
        this.p1 = new Player(this.gridPlayer1, startCol, startRow, GameEngine.defaultAppearance("p1"));
        this.p2 = new Player(this.gridPlayer2, startCol, startRow, GameEngine.defaultAppearance("p2"));
        
        // Tutoriel
        this.tutorial = new TutorialManager(this);
        
        // Mode BPM
        this.audio = new AudioManager();
        this.clock = new BpmClock({
            onTic: () => this.audio.playTic(),
            onBoom: () => {
                this.audio.playBoom();
                this.playBpmTurn();
            }
        });
        this.p1ActionQueue = [];
        this.p2ActionQueue = [];
        this.currentP1Action = null;
        this.currentP2Action = null;
        this.queueSlideAnim = 0;
        
        this.renderer = new Renderer(this);
    }

    /**
     * Apparence par défaut d'un joueur (avant personnalisation)
     * @param {string} role : "p1" ou "p2"
     * @return {Object} Apparence { shape, face, cheeks, feet, accessory, color }
     */
    static defaultAppearance(role) {
        return role === "p1"
            ? { shape: "slime", face: "happy", accessory: "sprout", color: ThemeColors.P1 }
            : { shape: "slime", face: "angry", accessory: "horns", color: ThemeColors.P2 };
    }

    /**
     * Layout de la carte de la partie : carte imposée (mapId) ou, à défaut, celle des règles
     * @return {Array<Array>} Layout de la carte
     */
    get currentLayout() {
        return LayoutPresets[this.mapId || GameConfig.MAP_LAYOUT] || LayoutPresets.classicLayout;
    }

    /**
     * Démarre une partie avec le mode et le rôle spécifiés
     * @param {string} mode : Mode de jeu ("ai", "pvp", "tutorial", "tutorial_bpm")
     * @param {string} role : Rôle du joueur local ("p1" ou "p2")
     * @param {Object} [options]
     * @param {string} [options.map] : Carte imposée (clé de LayoutPresets), sinon celle du mode (MODE_MAPS) ou des règles.
     *        Conservée pour les revanches, oubliée au retour au menu.
     */
    startGame(mode, role, { map } = {}) {
        this.audio.init();
        this.mapId = map || MODE_MAPS[mode] || null;
        // Carte différente de celle affichée : on reconstruit les grilles
        if (this.gridPlayer1.layout !== this.currentLayout) this.resetGame();
        this.gameMode = mode;
        this.myRole = role;

        if (role === "p1") {
            const profile = loadProfile();
            this.p1.specialAttack = profile.attack;
            this.p1.setAppearance(profile.appearance);
            if (mode !== "pvp") {
                this.p2.specialAttack = "col";
                this.p2.setAppearance(GameEngine.defaultAppearance("p2"));
            }
        }
        
        // Réinitialisation des Ticks de synchronisation
        this.resetTicks();

        if (mode.startsWith("tutorial")) {
            this.tutorial.start(mode);
        }
        
        if ((GameConfig.MODE_BPM && mode !== "tutorial") || mode === "tutorial_bpm") {
            this.startBpmLoop();
        }

        UI.prepareStartGame(this.myRole);
        this.gameState = "playing";
        this.renderer.layoutGrids();
    }

    /**
     * Remet à zéro la synchronisation des tours et abandonne le tour en cours de résolution
     */
    resetTicks() {
        this.turnSession++;
        this.sync.reset(this.myRole);
    }

    /**
     * Réinitialise les statistiques, les grilles (carte de la partie, voir currentLayout) et l'état du jeu
     */
    resetGame() {
        const layout = this.currentLayout;
        if (this.gridPlayer1.layout !== layout) {
            this.gridPlayer1 = new Grid(0, 0, 0, ThemeColors.GRID_P1, layout);
            this.gridPlayer2 = new Grid(0, 0, 0, ThemeColors.GRID_P2, layout);
            this.p1.grid = this.gridPlayer1;
            this.p2.grid = this.gridPlayer2;
            this.renderer.layoutGrids();
        }
        let startCol = Math.floor(this.gridPlayer1.cols / 2);
        let startRow = Math.floor(this.gridPlayer1.rows / 2);
        
        // Variables des joueurs
        this.p1.hp = GameConfig.MAX_HP;
        this.p1.energy = 0;
        this.p2.hp = GameConfig.MAX_HP;
        this.p2.energy = 0;
        this.p1.moveTo(startCol, startRow);
        this.p2.moveTo(startCol, startRow);
        SpecialRules.initPlayer(this.p1);
        SpecialRules.initPlayer(this.p2);
        this.isResolving = false;
        
        // Variables de la pile
        this.p1ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.p2ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.queueSlideAnim = 0;

        // Variables BPM
        this.resetTicks();
        this.currentP1Action = null;
        this.currentP2Action = null;
        
        // Variables de l'interface
        this.setAction(null);
        this.clock.stop();
        UI.resetActionButtons();
        UI.resetHUDState();
    }

    /**
     * Relance une partie après l'écran de fin
     */
    doRestartGame() {
        this.resetGame();
        UI.DOM.endScreen.hidden = true;
        this.localRematchReady = false;
        this.remoteRematchReady = false;
        this.gameState = "playing";

        if (GameConfig.MODE_BPM && this.gameMode !== "tutorial") {
            this.startBpmLoop();
        }
    }

    /**
     * Ferme la partie en cours et retourne au menu principal
     * @param {string} [targetMenu="base"] : Sous-menu à afficher
     */
    returnToMainMenu(targetMenu = "base") {
        this.mapId = null;
        this.resetGame();
        Network.closeNetwork();
        UI.showMainMenu(targetMenu);
        this.localRematchReady = false;
        this.remoteRematchReady = false;
        this.gameState = "menu";
        this.gameMode = null;
    }

    /**
     * Définit l'action sélectionnée par le joueur et affiche les aides visuelles
     * (cases accessibles, cibles d'attaque, invitation à toucher l'écran pour recharger)
     * @param {string|null} action : Type d'action sélectionné (null = aucune)
     */
    setAction(action) {
        this.actionActuelle = action;
        [this.gridPlayer1, this.gridPlayer2].forEach(g => {
            g.selectedCol = -1;
            g.selectedRow = -1;
            g.clearHighlights();
        });

        const p2 = this.myRole === "p2";
        if (action === "mouvement") {
            (p2 ? this.gridPlayer2 : this.gridPlayer1).highlightValidMoves(p2 ? this.p2 : this.p1);
        } else if (action && action.startsWith("attaque")) {
            (p2 ? this.gridPlayer1 : this.gridPlayer2).highlightTargets();
        }
        UI.setActionMode(action);
    }

    /**
     * Enregistre l'action choisie par le joueur et gère la synchronisation
     * @param {Object} myActionChoice : Action validée par le joueur
     */
    submitAction(myActionChoice) {
        this.isResolving = true;
        this.setAction(null);
        UI.resetActionButtons();
        
        if (this.gameMode === "tutorial") { 
            this.tutorial.interceptAction(myActionChoice);
            this.processTurnActions(myActionChoice, this.p2Action, false).catch(console.error);
            return;
        }

        if (this.gameMode === "tutorial_bpm") {
            this.tutorial.interceptAction(myActionChoice);
            this.currentP1Action = myActionChoice;
            this.currentP2Action = this.p2Action;
            return;
        }
        
        if (GameConfig.MODE_BPM) {
            if (this.myRole === "p1") this.currentP1Action = myActionChoice;
            else this.currentP2Action = myActionChoice;
            return;
        }

        if (this.gameMode === "ai") { 
            const p1Act = myActionChoice;
            const p2Act = Combat.generateAIPick(this.p1, this.p2);
            this.processTurnActions(p1Act, p2Act, false).catch(console.error);
        } else {
            this.commitTurnAction(myActionChoice);
        }
    }

    /**
     * Traite les messages reçus via le réseau PeerJS
     * @param {Object} data : Données reçues de l'adversaire
     */
    handleNetworkData(data) {
        if (data.type === "config") {
            if (this.gameMode === "pvp") return;   // Partie déjà lancée
            updateConfig(data.settings);
            
            this.p1.specialAttack = data.p1Special || "col";
            if (data.p1Appearance) this.p1.setAppearance(data.p1Appearance);

            const profile = loadProfile();
            this.p2.specialAttack = profile.attack;
            this.p2.setAppearance(profile.appearance);
            Network.sendData({
                type: "player_info",
                p2Special: profile.attack,
                p2Appearance: profile.appearance
            });
            
            this.resetGame();
            this.startGame("pvp", "p2");
        }
        else if (data.type === "player_info") {
            // Le J1 reçoit et valide l'attaque choisie par le J2
            this.p2.specialAttack = data.p2Special || "col";
            if (data.p2Appearance) this.p2.setAppearance(data.p2Appearance);
        }
        else if (data.type === "rematch") {
            this.remoteRematchReady = true;
            if (this.localRematchReady) this.doRestartGame();
        } 
        else if (data.type === "menu") {
            this.returnToMainMenu();
        } 
        else if (data.type === "action" || data.type === "bpm_action") {
            if (!Number.isInteger(data.tick) || !isValidAction(data.action)) return;
            this.sync.receive(data.tick, data.action);
            this.resolveIfReady();
        }
    }

    /**
     * Valide l'action locale du tour courant et l'envoie à l'adversaire (en ligne)
     * @param {Object} action : Action du joueur local
     */
    commitTurnAction(action) {
        if (!this.sync.commit(action)) return;
        Network.sendData({
            type: GameConfig.MODE_BPM ? "bpm_action" : "action",
            tick: this.sync.tick,
            action
        });
        this.resolveIfReady();
    }

    /**
     * Résout le tour en ligne si les actions des deux joueurs sont connues
     */
    resolveIfReady() {
        const turn = this.sync.takeReady();
        if (turn) this.processTurnActions(turn.p1, turn.p2, GameConfig.MODE_BPM).catch(console.error);
    }

    /**
     * Fait avancer le tutoriel
     */
    advanceTutorial() {
        if (this.tutorial) this.tutorial.advanceClick();
    }

    /**
     * Démarre la boucle temporelle du mode BPM
     */
    startBpmLoop() {
        this.p1ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.p2ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.currentP1Action = null;
        this.currentP2Action = null;
        
        this.clock.start({ tempo: GameConfig.BPM_TEMPO });
    }

    /** Vrai pendant une partie en ligne en mode BPM */
    get isBpmPvp() { return this.gameMode === "pvp" && GameConfig.MODE_BPM; }

    /**
     * Joue le tour du mode BPM au 3e temps ("boom"), avec les actions choisies pendant la mesure
     */
    playBpmTurn() {
        const none = { type: "none" };

        if (this.isBpmPvp) {
            // Action déjà envoyée, l'adversaire n'a pas répondu : le choix éventuel est gardé pour le tour d'après
            if (this.sync.hasCommitted) return;
            const key = this.myRole === "p1" ? "currentP1Action" : "currentP2Action";
            const action = this[key] || none;
            this[key] = null;
            this.commitTurnAction(action);
            return;
        }

        const p1Act = this.currentP1Action || none;
        const p2Act = this.gameMode === "ai" ? Combat.generateAIPick(this.p1, this.p2) : this.currentP2Action || none;
        this.currentP1Action = null;
        this.currentP2Action = null;
        this.processTurnActions(p1Act, p2Act, true).catch(console.error);
    }

    /**
     * Exécute séquentiellement les mouvements, recharges et attaques d'un tour
     * @param {Object} p1Act : Action du joueur 1
     * @param {Object} p2Act : Action du joueur 2
     * @param {boolean} isBpm : Indique si le tour est résolu en mode BPM
     * @return {Promise<void>}
     */
    async processTurnActions(p1Act, p2Act, isBpm) {
        this.isResolving = true;
        // Partie quittée ou relancée pendant une pause : la suite du tour est abandonnée
        const session = this.turnSession;

        // Mouvements
        if (p1Act.type === "mouvement") Combat.executeAction(this.p1, p1Act);
        if (p2Act.type === "mouvement") Combat.executeAction(this.p2, p2Act);
        
        if (!isBpm) await wait(150);
        if (session !== this.turnSession) return;

        // Recharges
        if (p1Act.type === "recharge") Combat.executeAction(this.p1, p1Act);
        if (p2Act.type === "recharge") Combat.executeAction(this.p2, p2Act);
        
        if (!isBpm) await wait(150);
        if (session !== this.turnSession) return;

        // Règles spéciales (portée)
        SpecialRules.onTurnEnd(this.p1, p1Act);
        SpecialRules.onTurnEnd(this.p2, p2Act);

        // Attaques et file d'attente
        let p1QueuedAttack = p1Act.type.startsWith("attaque") ? p1Act : null;
        let p2QueuedAttack = p2Act.type.startsWith("attaque") ? p2Act : null;

        Combat.consumeAttackEnergy(this.p1, p1QueuedAttack);
        Combat.consumeAttackEnergy(this.p2, p2QueuedAttack);

        let p1IncomingAttack = null;
        let p2IncomingAttack = null;

        if (GameConfig.BPM_QUEUE_SIZE === 0) {
            p1IncomingAttack = p1QueuedAttack;
            p2IncomingAttack = p2QueuedAttack;
        } else {
            p1IncomingAttack = this.p1ActionQueue.shift();
            p2IncomingAttack = this.p2ActionQueue.shift();
            this.p1ActionQueue.push(p1QueuedAttack);
            this.p2ActionQueue.push(p2QueuedAttack);
        }
        this.queueSlideAnim = 1.0;

        Combat.applyBpmAttack(p1IncomingAttack, this.p2, this.gridPlayer2);
        Combat.applyBpmAttack(p2IncomingAttack, this.p1, this.gridPlayer1);

        await wait(300);
        if (session === this.turnSession) this.finalizeTurnResolution(p1Act);
    }

    /**
     * Nettoie l'état de fin de tour et vérifie la condition de victoire
     * @param {Object} [p1Act] : Action réellement jouée par le joueur 1 pendant ce tour (pour le tutoriel)
     */
    finalizeTurnResolution(p1Act) {
        this.gridPlayer1.selectedCol = -1;
        this.gridPlayer1.selectedRow = -1;
        this.gridPlayer2.selectedCol = -1;
        this.gridPlayer2.selectedRow = -1;
        if (this.gameMode === "tutorial" || this.gameMode === "tutorial_bpm") {
            this.tutorial.verifyTurn(p1Act);
        }
        if (this.p1.hp <= 0 || this.p2.hp <= 0) {
            if (GameConfig.MODE_BPM) this.clock.stop();
            this.gameState = "end";
            UI.showGameOver(this.myRole, this.p1, this.p2);
        } else {
            // Action choisie en attendant l'adversaire (BPM en ligne) : elle reste verrouillée pour le prochain "boom"
            this.isResolving = this.isBpmPvp && !!(this.currentP1Action || this.currentP2Action);
            // Déplacement sélectionné mais pas encore joué (mode BPM) : la portée a pu changer
            if (this.actionActuelle === "mouvement") this.setAction("mouvement");
            this.sync.next();
        }
    }
}
