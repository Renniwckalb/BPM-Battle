import { DOM, showToast } from './ui.js';
import * as Network from '../systems/network.js';
import { GameConfig, updateConfig } from '../core/config.js';
import { setLanguage, getText, flags } from './lang.js';
import { GamePresets } from '../data/presets.js';
import { loadProfile } from '../core/profile.js';
import { setupPersonalization } from './personalization.js';
import { setupRulesSettings, getSettingsFromUI } from './rulesSettings.js';

/**
 * Initialise tous les événements de navigation et d'interaction des menus
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupMenu(engine) {
    // --- MODE SOLO (IA) ---
    DOM.btnAI.addEventListener("click", () => {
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
        if(DOM.codeDisplay && !DOM.codeDisplay.hidden){
            Network.closeNetwork();
            DOM.codeDisplay.hidden = true;
        }
    });

    // Retour du Multijoueur vers Racine
    DOM.btnBackMultiplayer.addEventListener("click", () => {
        DOM.menuMultiplayer.hidden = true;
        DOM.menuBase.hidden = false;
    });

    // Accès aux Paramètres de salle
    DOM.btnHostMenu.addEventListener("click", () => {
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
        if(DOM.codeDisplay && !DOM.codeDisplay.hidden){
            Network.closeNetwork();
            DOM.codeDisplay.hidden = true;
        }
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

    // --- GESTION DE LA LANGUE ---
    // Ouvrir/Fermer la liste des langues
    DOM.btnLang.addEventListener("click", () => {
        DOM.langMenu.hidden = !DOM.langMenu.hidden;
    });

    // Choisir une langue dans la liste
    DOM.langOptions.forEach(btn => {
        btn.addEventListener("click", (e) => {
            const selectedLang = e.target.getAttribute("data-lang");
            setLanguage(selectedLang);
            DOM.btnLang.innerText = flags[selectedLang];
            DOM.langMenu.hidden = true;
            if (!DOM.codeDisplay.hidden && DOM.codeDisplay.dataset.code) {
                DOM.codeDisplay.innerText = getText("code_display") + DOM.codeDisplay.dataset.code;
            }
        });
    });

    // Fermer le menu langue au clic extérieur
    document.addEventListener("click", (e) => {
        if (!e.target.closest("#lang-container")) {
            if (DOM.langMenu) DOM.langMenu.hidden = true;
        }
    });

    // --- GESTION DU MULTIJOUEUR (PVP) ---
    // Adversaire déconnecté (fermeture de page, perte de réseau, limite de relais...)
    Network.onConnectionLost((reason) => {
        engine.returnToMainMenu("multiplayer");
        showToast(getText("lost_" + reason.replace("-", "_")));
    });

    // Créer une partie (Host)
    DOM.btnHostStart.addEventListener("click", () => {
        const settings = getSettingsFromUI();
        updateConfig(settings);
        
        Network.hostGame(
            (code) => {
                DOM.codeDisplay.hidden = false;
                DOM.codeDisplay.dataset.code = code;
                DOM.codeDisplay.innerText = getText("code_display") + code;
                DOM.btnBackMenu.hidden = false;
                DOM.btnHostStart.hidden = true;
                DOM.btnAI.hidden = true;
                DOM.rulesContainer.hidden = true;
            },
            () => {
                const profile = loadProfile();
                Network.sendData({ 
                    type: "config", 
                    settings: GameConfig,
                    p1Special: profile.attack,
                    p1Appearance: profile.appearance
                });
                
                engine.resetGame();
                engine.startGame("pvp", "p1");
            },
            (data) => engine.handleNetworkData(data),
            (err) => {
                if (err.type === 'peer-unavailable') return;
                DOM.codeDisplay.hidden = false;
                DOM.codeDisplay.innerText = getText("host_error");
            }
        );
    });

    // Rejoindre une partie (Client)
    DOM.inputJoin.addEventListener("input", () => DOM.inputJoin.setCustomValidity(""));
    DOM.btnJoin.addEventListener("click", () => {
        const code = DOM.inputJoin.value.trim();
        if (code) {
            DOM.inputJoin.setCustomValidity("");
            Network.joinGame(
                code,
                () => {
                    console.log("Connecté, en attente des paramètres...");
                },
                (data) => engine.handleNetworkData(data),
                (err) => {
                    const key = {
                        'peer-unavailable': "join_error",
                        'connection-timeout': "link_error",
                        'relay-limit': "relay_limit_error",
                        'offline': "offline_error"
                    }[err.type] || "host_error";
                    DOM.inputJoin.setCustomValidity(getText(key));
                    DOM.inputJoin.reportValidity();
                }
            );
        }
    });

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
