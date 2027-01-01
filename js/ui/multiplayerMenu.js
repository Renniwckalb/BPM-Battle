// --- MULTIJOUEUR : créer ou rejoindre une salle ---

import { DOM } from './dom.js';
import { showToast } from './toast.js';
import { getText } from './lang.js';
import { getSettingsFromUI } from './rulesSettings.js';
import * as Network from '../systems/network.js';
import { GameConfig, updateConfig } from '../core/config.js';
import { loadProfile } from '../core/profile.js';

/**
 * Initialise la création de salle, la connexion par code et la gestion des déconnexions
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupMultiplayerMenu(engine) {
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
                    p1Specials: profile.attacks,
                    p1Appearance: profile.appearance
                });
                
                // La partie démarre quand l'invité a lu les règles (message player_info, voir engine.js)
                engine.awaitingGuest = true;
                delete DOM.codeDisplay.dataset.code;
                DOM.codeDisplay.innerText = getText("waiting_guest");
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
}
