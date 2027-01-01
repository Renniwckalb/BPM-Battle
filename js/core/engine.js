import Grid from '../entities/grid.js';
import Player from '../entities/player.js';
import * as Combat from '../gameplay/combat.js';
import { createSeed, createSharedRandom, getPlayerLevel, isSeed, isWorn, normalizeHeightRules } from '../gameplay/accuracy.js';
import * as UI from '../ui/ui.js';
import Renderer from '../render/renderer.js';
import { effects } from '../render/effects.js';
import * as Network from '../systems/network.js';
import TurnSync from '../systems/turnSync.js';
import BpmClock from '../systems/bpmClock.js';
import TutorialManager from '../gameplay/tutorial.js';
import { GameConfig, updateConfig, ThemeColors } from './config.js';
import AudioManager from '../systems/audio.js';
import { LayoutPresets } from '../data/maps.js';
import { LESSONS } from '../data/lessons.js';
import { SpecialRules } from '../gameplay/rules.js';
import { normalizeParries, resetParries } from '../gameplay/parry.js';
import { loadProfile } from './profile.js';
import { needsParryHint } from './parryHint.js';
import { countRecharge } from './rechargeHint.js';
import { normalizeAttacks } from '../data/attacks.js';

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
    if (action.type === "parade" && action.col === undefined && action.row === undefined) return true;   // Sur place
    if (action.feint) return Combat.canFeint() && ["attaque_normale", "attaque_special", "attaque_ultime"].includes(action.type);
    if (action.type === "attaque_ultime" && !Array.isArray(action.ids)) return false;
    return ["mouvement", "parade", "attaque_normale", "attaque_special", "attaque_ultime"].includes(action.type)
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
        this.awaitingGuest = false;   // Hôte : l'invité lit les règles, la partie démarre quand il est prêt
        this.earlyMessages = null;    // Décompte en cours : actions reçues avant le début de la partie (sinon null)
        this.playHeldAction = () => {};   // Joue l'action visée par un doigt encore posé (donnée par js/systems/input.js)
        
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
        effects.audio = this.audio;
        this.clock = new BpmClock({
            onTic: () => this.audio.play("tic"),
            onBoom: () => {
                this.audio.play("boom");
                this.playBpmTurn();
            }
        });
        this.p1ActionQueue = [];
        this.p2ActionQueue = [];
        this.p1Strikes = [];       // Frappes du joueur 1 qui continuent aux tours suivants
        this.p2Strikes = [];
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
     * @param {string} mode : Mode de jeu ("ai", "pvp", "tutorial")
     * @param {string} role : Rôle du joueur local ("p1" ou "p2")
     * @param {Object} [options]
     * @param {string} [options.map] : Carte imposée (clé de LayoutPresets), sinon celle des règles.
     *        Conservée pour les revanches, oubliée au retour au menu.
     */
    startGame(mode, role, { map } = {}) {
        this.audio.init();
        this.mapId = map || null;
        // Carte différente de celle affichée : on reconstruit les grilles
        if (this.gridPlayer1.layout !== this.currentLayout) this.resetGame();
        this.gameMode = mode;
        this.myRole = role;
        effects.localPlayer = role === "p2" ? this.p2 : this.p1;

        if (role === "p1") {
            const profile = loadProfile();
            this.p1.specialAttacks = profile.attacks;
            this.p1.setAppearance(profile.appearance);
            if (mode !== "pvp") {
                this.p2.specialAttacks = normalizeAttacks();
                this.p2.setAppearance(GameEngine.defaultAppearance("p2"));
            }
        }
        
        // Réinitialisation des Ticks de synchronisation
        this.resetTicks();

        if (GameConfig.MODE_BPM) this.startBpmLoop();

        UI.prepareStartGame(this.myRole);
        this.gameState = "playing";
        this.renderer.layoutGrids();
    }

    /**
     * Démarre une leçon du tutoriel
     * @param {string} id : Identifiant de la leçon (js/data/lessons.js)
     */
    startLesson(id) {
        const lesson = LESSONS.find(l => l.id === id);
        updateConfig({ ...lesson.rules, PARRIES: lesson.parries || 0 });   // Parade : seulement dans sa leçon
        this.resetGame();
        UI.DOM.endScreen.hidden = true;
        this.startGame("tutorial", "p1", { map: lesson.map });
        this.tutorial.start(id);
        this.renderer.layoutGrids();   // Place les îles sous la boîte de texte, qui vient d'apparaître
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
        this.tutorial.stop();
        effects.clear();
        this.audio.stopEnd();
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
        this.p1.still = 0;
        this.p2.still = 0;
        resetParries(this.p1);
        resetParries(this.p2);
        this.p1.moveTo(startCol, startRow);
        this.p2.moveTo(startCol, startRow);
        SpecialRules.initPlayer(this.p1);
        SpecialRules.initPlayer(this.p2);
        this.isResolving = false;
        
        // Variables de la pile
        this.p1ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.p2ActionQueue = Array(GameConfig.BPM_QUEUE_SIZE).fill(null);
        this.queueSlideAnim = 0;
        this.p1Strikes = [];
        this.p2Strikes = [];
        this.gridPlayer1.markThreats([]);
        this.gridPlayer2.markThreats([]);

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

        if (GameConfig.MODE_BPM) {
            this.startBpmLoop();
        }
    }

    /**
     * Ferme la partie en cours et retourne au menu principal
     * @param {string} [targetMenu="base"] : Sous-menu à afficher
     */
    returnToMainMenu(targetMenu = "base") {
        this.mapId = null;
        this.awaitingGuest = false;
        this.earlyMessages = null;
        UI.cancelCountdown();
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
        const me = p2 ? this.p2 : this.p1;
        const mustMove = action === "parade" && isWorn(me, 1);
        // Bouclier en transparence autour de son personnage : rien ne part vers l'adversaire avant le tour
        this.p1.guardPreview = action === "parade" && !p2;
        this.p2.guardPreview = action === "parade" && p2;
        this.gridPlayer1.guarding = this.p1.guardPreview;
        this.gridPlayer2.guarding = this.p2.guardPreview;
        if (action === "mouvement" || action === "parade") {
            (p2 ? this.gridPlayer2 : this.gridPlayer1).highlightValidMoves(me, action === "parade" && !mustMove);
        } else if (action && action.startsWith("attaque")) {
            (p2 ? this.gridPlayer1 : this.gridPlayer2).highlightTargets();
        }
        const swipeTip = action === "mouvement" && me.parries > 0 && this.gameMode !== "tutorial" && needsParryHint();
        UI.setActionMode(action, { mustMove, swipeTip });
        this.tutorial.onAction(action);
    }

    /**
     * Enregistre l'action choisie par le joueur et gère la synchronisation
     * @param {Object} myActionChoice : Action validée par le joueur
     */
    submitAction(myActionChoice) {
        const tutorial = this.gameMode === "tutorial";
        if (tutorial && !this.tutorial.accept(myActionChoice)) return;   // Le joueur peut réessayer
        this.isResolving = true;
        if (tutorial && GameConfig.MODE_BPM) {
            this.currentP2Action = this.tutorial.getOpponentAction(myActionChoice);
            this.currentP1Action = myActionChoice;   // Avant setAction : la consigne devient « attends le BOOM »
        }
        this.setAction(null);
        UI.resetActionButtons();
        
        if (tutorial) {
            if (!GameConfig.MODE_BPM) {
                this.processTurnActions(myActionChoice, this.tutorial.getOpponentAction(myActionChoice), false).catch(console.error);
            }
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
            if (this.gameMode === "pvp" || this.earlyMessages) return;   // Partie déjà lancée
            updateConfig({ ...data.settings, ...normalizeHeightRules(data.settings), PARRIES: normalizeParries(data.settings?.PARRIES) });
            
            this.p1.specialAttacks = normalizeAttacks(data.p1Specials);
            if (data.p1Appearance) this.p1.setAppearance(data.p1Appearance);

            UI.showHostRules(GameConfig, {
                onLeave: () => this.returnToMainMenu("multiplayer"),
                onReady: () => {
                    const profile = loadProfile();
                    this.p2.specialAttacks = profile.attacks;
                    this.p2.setAppearance(profile.appearance);
                    // L'hôte démarre en recevant ce message
                    Network.sendData({
                        type: "player_info",
                        p2Specials: profile.attacks,
                        p2Appearance: profile.appearance
                    });
                    this.startOnline("p2");
                }
            });
        }
        else if (data.type === "player_info") {
            // L'invité est prêt : le J1 valide les attaques choisies par le J2, et la partie démarre
            if (!this.awaitingGuest) return;
            this.awaitingGuest = false;
            this.p2.specialAttacks = normalizeAttacks(data.p2Specials);
            if (data.p2Appearance) this.p2.setAppearance(data.p2Appearance);
            this.startOnline("p1");
        }
        else if (data.type === "rematch") {
            this.remoteRematchReady = true;
            if (this.localRematchReady) this.doRestartGame();
        } 
        else if (data.type === "menu") {
            this.returnToMainMenu();
        } 
        else if (data.type === "action" || data.type === "bpm_action") {
            if (!Number.isInteger(data.tick) || !isValidAction(data.action) || !isSeed(data.action.seed)) return;
            if (this.earlyMessages) {
                // Le décompte de l'adversaire a fini avant le nôtre
                if (this.earlyMessages.length < 4) this.earlyMessages.push(data);
                return;
            }
            this.sync.receive(data.tick, data.action);
            this.resolveIfReady();
        }
    }

    /**
     * Démarre une partie en ligne après un décompte, lancé chez les deux joueurs quand l'invité est prêt
     * @param {string} role : Rôle du joueur local ("p1" = hôte, "p2" = invité)
     */
    startOnline(role) {
        this.earlyMessages = [];
        UI.showCountdown(role === "p1" ? "guest_ready" : "fight_soon", {
            onStep: () => this.audio.play("tic"),
            onEnd: () => {
                const messages = this.earlyMessages;
                this.earlyMessages = null;
                this.resetGame();
                this.startGame("pvp", role);
                messages.forEach(data => this.handleNetworkData(data));
            }
        });
    }

    /**
     * Valide l'action locale du tour courant et l'envoie à l'adversaire (en ligne)
     * @param {Object} action : Action du joueur local
     */
    commitTurnAction(action) {
        action = { ...action, seed: createSeed() };   // Tirages du tour : voir createSharedRandom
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
        this.tutorial.advanceClick();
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
     * Action choisie mais pas validée quand le BOOM arrive : la recharge ou la parade part quand même, une attaque devient une
     * feinte (voir Combat.buildUnconfirmedAction). Le choix est alors consommé.
     * @return {Object|null} Action à jouer (null = rien)
     */
    takeUnconfirmedAction() {
        const action = Combat.buildUnconfirmedAction(this.actionActuelle, this.myRole === "p2" ? this.p2 : this.p1);
        if (!action) return null;
        if (this.gameMode === "tutorial") {
            if (!this.tutorial.acceptUnconfirmed(action)) return null;
            this.currentP2Action = this.tutorial.getOpponentAction(action);
        }
        this.setAction(null);
        UI.resetActionButtons();
        return action;
    }

    /**
     * Joue le tour du mode BPM au 3e temps ("boom"), avec les actions choisies pendant la mesure
     */
    playBpmTurn() {
        const none = { type: "none" };

        if (this.isBpmPvp) {
            // Action déjà envoyée, l'adversaire n'a pas répondu : le choix éventuel est gardé pour le tour d'après
            if (this.sync.hasCommitted) return;
            this.playHeldAction();
            const key = this.myRole === "p1" ? "currentP1Action" : "currentP2Action";
            const action = this[key] || this.takeUnconfirmedAction() || none;
            this[key] = null;
            this.commitTurnAction(action);
            return;
        }

        this.playHeldAction();
        const p1Act = this.currentP1Action || this.takeUnconfirmedAction() || none;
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

        // Mouvements et parades (bouger remet le compteur de tours immobiles à zéro)
        this.p1.still++;
        this.p2.still++;
        const moves = ["mouvement", "parade"];
        if (moves.includes(p1Act.type)) Combat.executeAction(this.p1, p1Act);
        if (moves.includes(p2Act.type)) Combat.executeAction(this.p2, p2Act);
        
        if (!isBpm) await wait(150);
        if (session !== this.turnSession) return;

        // Recharges
        if (p1Act.type === "recharge") Combat.executeAction(this.p1, p1Act);
        if (p2Act.type === "recharge") Combat.executeAction(this.p2, p2Act);
        if ((this.myRole === "p2" ? p2Act : p1Act).type === "recharge") countRecharge();
        
        if (!isBpm) await wait(150);
        if (session !== this.turnSession) return;

        // Règles spéciales (portée)
        SpecialRules.onTurnEnd(this.p1, p1Act);
        SpecialRules.onTurnEnd(this.p2, p2Act);

        // Attaques et file d'attente
        // Le niveau de l'attaquant est retenu au lancement : bouger ensuite ne change pas les chances d'une attaque dans la pile
        const launch = (act, player) => (act.type.startsWith("attaque") ? { ...act, level: getPlayerLevel(player) } : null);
        let p1QueuedAttack = launch(p1Act, this.p1);
        let p2QueuedAttack = launch(p2Act, this.p2);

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

        // En ligne, les deux appareils doivent tirer les mêmes nombres : toujours un par joueur, joueur 1 d'abord
        const random = this.gameMode === "pvp" ? createSharedRandom(p1Act.seed, p2Act.seed) : Math.random;
        const p1Roll = random(), p2Roll = random();
        this.p1Strikes = Combat.applyAttack(p1IncomingAttack, this.p1Strikes, this.p1, this.p2, this.gridPlayer2, p1Roll);
        this.p2Strikes = Combat.applyAttack(p2IncomingAttack, this.p2Strikes, this.p2, this.p1, this.gridPlayer1, p2Roll);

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
        // Une leçon ne se perd pas : c'est elle qui décide de sa fin
        const tutorial = this.gameMode === "tutorial";
        if (!tutorial && (this.p1.hp <= 0 || this.p2.hp <= 0)) {
            if (GameConfig.MODE_BPM) this.clock.stop();
            this.gameState = "end";
            UI.showGameOver(this.myRole, this.p1, this.p2);
            const [me, opponent] = this.myRole === "p2" ? [this.p2, this.p1] : [this.p1, this.p2];
            this.audio.playEnd(me.hp > 0 ? "win" : opponent.hp > 0 ? "lose" : "draw");
        } else {
            // Action choisie en attendant l'adversaire (BPM en ligne) : elle reste verrouillée pour le prochain "boom"
            this.isResolving = this.isBpmPvp && !!(this.currentP1Action || this.currentP2Action);
            // Déplacement ou parade sélectionné mais pas encore joué (mode BPM) : la portée a pu changer
            if (["mouvement", "parade"].includes(this.actionActuelle)) this.setAction(this.actionActuelle);
            this.sync.next();
            if (tutorial) this.tutorial.verifyTurn(p1Act);
        }
    }
}
