// --- ÉCRANS : menu principal, début et fin de partie ---

import { DOM, STATS } from './dom.js';
import { getText } from './lang.js';
import { updateTutorialStep } from './tutorialBox.js';

/**
 * Affiche l'écran de fin de partie avec le résultat (Victoire, Défaite, Égalité)
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 * @param {Player} p1 : Instance du joueur 1
 * @param {Player} p2 : Instance du joueur 2
 */
export function showGameOver(myRole, p1, p2) {
    DOM.endScreen.hidden = false;
    DOM.btnRestart.hidden = false; 
    DOM.rematchWaitingMessage.hidden = true;
    
    if(p1.hp <= 0 && p2.hp <= 0){
        DOM.endMessage.innerHTML = getText("draw");
    }
    else {
        if (myRole === "p1") {
            DOM.endMessage.innerText = (p1.hp > 0) ? getText("win") : getText("lose");
        } else {
            DOM.endMessage.innerText = (p2.hp > 0) ? getText("win") : getText("lose");
        }
    }
}

/**
 * Masque l'écran de jeu ou de fin et affiche le menu principal
 * @param {string} [targetMenu="base"] : Sous-menu à ouvrir ("base" ou "multiplayer")
 */
export function showMainMenu(targetMenu = "base") {
    DOM.endScreen.hidden = true;
    DOM.mainMenu.hidden = false;
    
    // Cacher
    DOM.menuBase.hidden = true;
    DOM.menuMultiplayer.hidden = true;
    DOM.menuSettings.hidden = true;
    DOM.menuTutorial.hidden = true;
    if (DOM.menuPersonalization) DOM.menuPersonalization.hidden = true;
    
    // Afficher
    if (targetMenu === "multiplayer") {
        DOM.menuMultiplayer.hidden = false;
    } else {
        DOM.menuBase.hidden = false;
    }
    
    DOM.codeDisplay.hidden = true;
    DOM.btnHostStart.hidden = false;
    DOM.btnAI.hidden = false;
    DOM.btnBackMenu.hidden = true;
    DOM.inputJoin.value = "";
    DOM.tutorialBox.hidden = true;
    updateTutorialStep(0, 0);
}

/**
 * Masque le menu principal et positionne les conteneurs de statistiques selon le rôle
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 */
export function prepareStartGame(myRole) {
    DOM.mainMenu.hidden = true;
    const me = (myRole === "p2") ? STATS.p2.root : STATS.p1.root;
    const opponent = (myRole === "p2") ? STATS.p1.root : STATS.p2.root;
    me.className = "stats-container player-stats";
    opponent.className = "stats-container opponent-stats";
}
