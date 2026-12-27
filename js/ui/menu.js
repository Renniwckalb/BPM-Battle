import { DOM } from './dom.js';
import * as Network from '../systems/network.js';
import { updateConfig } from '../core/config.js';
import { GamePresets } from '../data/presets.js';
import { setupLangMenu } from './langMenu.js';
import { setupMultiplayerMenu } from './multiplayerMenu.js';
import { setupPersonalization } from './personalization.js';
import { setupRulesSettings, getSettingsFromUI } from './rulesSettings.js';

/**
 * Initialise tous les événements de navigation et d'interaction des menus
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupMenu(engine) {
    // --- MODE SOLO (IA) ---
    DOM.btnAI.addEventListener("click", () => {
        Network.closeNetwork();   // Une salle en cours de création ne doit pas interrompre la partie
        const settings = getSettingsFromUI();
        updateConfig(settings);
        engine.resetGame();
        engine.startGame("ai", "p1");
    });

    /// --- NAVIGATION DES MENUS ---
    // Accès Multijoueur
    DOM.btnMultiplayer.addEventListener("click", () => {
        DOM.menuBase.hidden = true;
        DOM.menuMultiplayer.hidden = false;
    });

    // Retour du Multijoueur vers Racine
    DOM.btnBackMultiplayer.addEventListener("click", () => {
        Network.closeNetwork();   // Abandonne une connexion en cours
        DOM.menuMultiplayer.hidden = true;
        DOM.menuBase.hidden = false;
    });

    // Accès aux Paramètres de salle
    DOM.btnHostMenu.addEventListener("click", () => {
        Network.closeNetwork();
        DOM.menuMultiplayer.hidden = true;
        DOM.menuSettings.hidden = false;
        DOM.rulesContainer.hidden = false;
        DOM.btnBackMenu.hidden = false;
        DOM.btnHostStart.hidden = false;
        DOM.btnAI.hidden = false;
    });

    // Retour des Paramètres vers Multijoueur
    DOM.btnBackMenu.addEventListener("click", () => {
        DOM.menuSettings.hidden = true;
        DOM.menuMultiplayer.hidden = false;
        DOM.btnBackMenu.hidden = true;
        // Même si le code n'est pas encore affiché : la salle est peut-être en cours de création
        Network.closeNetwork();
        DOM.codeDisplay.hidden = true;
    });

    // Bouton tutoriel de l'écran d'accueil
    DOM.btnTutorial.addEventListener("click", () => {
        DOM.menuBase.hidden = true;
        DOM.menuTutorial.hidden = false;
    });

    // Bouton retour du sous-menu tutoriel
    DOM.btnBackTut.addEventListener("click", () => {
        DOM.menuTutorial.hidden = true;
        DOM.menuBase.hidden = false;
    });

    // Lancement du tutoriel de base
    DOM.btnTutBase.addEventListener("click", () => {
        updateConfig(GamePresets.classique);
        engine.resetGame();
        engine.startGame("tutorial", "p1");
    });

    // Lancement du tutoriel BPM
    DOM.btnTutBpm.addEventListener("click", () => {
        updateConfig(GamePresets.bpmTutoriel);
        engine.resetGame();
        engine.startGame("tutorial_bpm", "p1");
    });

    // --- LANGUES (js/ui/langMenu.js) ET MULTIJOUEUR (js/ui/multiplayerMenu.js) ---
    setupLangMenu();
    setupMultiplayerMenu(engine);

    // --- GESTION DE FIN DE PARTIE ---
    DOM.btnRestart.addEventListener("click", () => {
        if (engine.gameMode === "ai") {
            engine.doRestartGame();
        } else if (engine.gameMode === "pvp") {
            engine.localRematchReady = true;
            Network.sendData({ type: "rematch" });
            DOM.btnRestart.hidden = true;
            DOM.rematchWaitingMessage.hidden = false;
            if (engine.remoteRematchReady) engine.doRestartGame();
        }
    });

    DOM.btnMenuPrincipal.addEventListener("click", () => {
        if (engine.gameMode === "pvp") {
            Network.sendData({ type: "menu" });
            setTimeout(() => {
                engine.returnToMainMenu("multiplayer");
            }, 100);
        } else {
            engine.returnToMainMenu("base");
        }
    });

    // --- PERSONNALISATION (js/ui/personalization.js) ---
    const personalization = setupPersonalization({
        onClose: () => { DOM.menuMultiplayer.hidden = false; }
    });
    DOM.btnPersoMenu.addEventListener("click", () => {
        DOM.menuMultiplayer.hidden = true;
        personalization.open();
    });

    // --- RÈGLES DE LA PARTIE (js/ui/rulesSettings.js) ---
    setupRulesSettings();
}
