// --- ÉCRANS : menu principal, début et fin de partie ---

import { DOM, STATS } from './dom.js';
import { getText } from './lang.js';
import { renderRichText } from './tutorialBox.js';
import { refreshTutorialMenu } from './tutorialMenu.js';

/**
 * Affiche l'écran de fin de partie avec le résultat (Victoire, Défaite, Égalité)
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 * @param {Player} p1 : Instance du joueur 1
 * @param {Player} p2 : Instance du joueur 2
 */
export function showGameOver(myRole, p1, p2) {
    DOM.endScreen.hidden = false;
    [DOM.lessonEnd, DOM.btnNextLesson, DOM.btnPractice].forEach(el => { el.hidden = true; });
    DOM.btnRestart.hidden = false; 
    DOM.btnMenuPrincipal.innerText = getText("btn_main_menu");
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
 * Affiche le bilan d'une leçon de tutoriel
 * @param {string} id : Identifiant de la leçon
 * @param {Object} actions
 * @param {Function} [actions.onNext] : Lance la leçon suivante (absente après la dernière)
 * @param {Function} actions.onPractice : Lance un combat d'entraînement
 */
export function showLessonEnd(id, { onNext, onPractice }) {
    DOM.endScreen.hidden = false;
    DOM.btnRestart.hidden = true;
    DOM.rematchWaitingMessage.hidden = true;
    DOM.endMessage.innerText = getText("lesson_done");
    DOM.lessonEnd.hidden = false;
    renderRichText(DOM.lessonEnd, getText(`tut_${id}_end`));
    DOM.btnNextLesson.hidden = !onNext;
    DOM.btnNextLesson.onclick = onNext || null;
    DOM.btnMenuPrincipal.innerText = getText("tutorial_title");   // Ramène à la liste des leçons
    DOM.btnPractice.hidden = false;
    DOM.btnPractice.onclick = () => {
        DOM.endScreen.hidden = true;
        onPractice();
    };
}

/**
 * Masque l'écran de jeu ou de fin et affiche le menu principal
 * @param {string} [targetMenu="base"] : Sous-menu à ouvrir ("base", "multiplayer" ou "tutorial")
 */
export function showMainMenu(targetMenu = "base") {
    DOM.endScreen.hidden = true;
    DOM.mainMenu.hidden = false;
    
    // Cacher
    DOM.menuBase.hidden = true;
    DOM.menuMultiplayer.hidden = true;
    DOM.menuSettings.hidden = true;
    DOM.menuHostRules.hidden = true;
    DOM.menuTutorial.hidden = true;
    DOM.menuOptions.hidden = true;
    if (DOM.menuPersonalization) DOM.menuPersonalization.hidden = true;
    
    // Afficher
    if (targetMenu === "multiplayer") {
        DOM.menuMultiplayer.hidden = false;
    } else if (targetMenu === "tutorial") {
        refreshTutorialMenu();
        DOM.menuTutorial.hidden = false;
    } else {
        DOM.menuBase.hidden = false;
    }
    
    DOM.codeDisplay.hidden = true;
    DOM.btnHostStart.hidden = false;
    DOM.btnAI.hidden = false;
    DOM.btnBackMenu.hidden = true;
    DOM.inputJoin.value = "";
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
