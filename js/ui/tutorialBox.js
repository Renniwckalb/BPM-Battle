// --- BOÎTE DE TEXTE DU TUTORIEL ---
// Consigne de l'étape et mise en évidence des éléments HTML concernés (le canvas : js/render/tutorialOverlay.js).

import { DOM } from './dom.js';
import { getText } from './lang.js';

/**
 * Met à jour le texte du tutoriel et met en surbrillance les éléments d'interface correspondants
 * @param {number} stepNumber : Numéro de l'étape actuelle
 * @param {number} [p1Energy=0] : Énergie actuelle du joueur 1
 * @param {boolean} [isFail=false] : Indique si le joueur s'est trompé d'action
 */
export function updateTutorialStep(stepNumber, p1Energy = 0, isFail = false) {
    if ((stepNumber > 0 && stepNumber <= 15) || (stepNumber >= 20 && stepNumber <= 25)) {
        // Pas de message d'erreur pour cette étape : on réaffiche la consigne plutôt que la clé brute
        const failKey = `tut_fail_${stepNumber}`;
        const textKey = isFail && getText(failKey) !== failKey ? failKey : `tut_${stepNumber}`;
        DOM.tutorialMessage.innerText = getText(textKey);
    }

    const hearts = [DOM.heartsP1Container, DOM.heartsP2Container];
    const energies = [DOM.energyP1Container, DOM.energyP2Container];
    [...hearts, ...energies].forEach(el => el.classList.remove("highlight-ui"));
    DOM.boutons.forEach(btn => btn.classList.remove("btn-tutorial-highlight"));
    window.highlightBpmQueue = false;

    switch (stepNumber) {
        case 5:
            hearts.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 6:
            energies.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 7:
            DOM.boutons.forEach(btn => btn.classList.add("btn-tutorial-highlight"));
            break;
        case 9:
        case 22:
            DOM.btnMove.classList.add("btn-tutorial-highlight");
            break;
        case 10:
        case 12:
        case 23:
            DOM.btnRecharge.classList.add("btn-tutorial-highlight");
            break;
        case 11:
        case 13:
            energies.forEach(el => el.classList.add("highlight-ui"));
            DOM.btnAttack.classList.add("btn-tutorial-highlight");
            break;
        case 14:
            if (p1Energy < 3) DOM.btnRecharge.classList.add("btn-tutorial-highlight");
            else DOM.btnSpecial.classList.add("btn-tutorial-highlight");
            energies.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 24:
            energies.forEach(el => el.classList.add("highlight-ui"));
            DOM.btnAttack.classList.add("btn-tutorial-highlight");
            window.highlightBpmQueue = true;
            break;
        case 25:
            window.highlightBpmQueue = true;
            break;
    }
}
