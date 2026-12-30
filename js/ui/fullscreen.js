// --- BOUTON « PLEIN ÉCRAN » DES PARAMÈTRES ---
// Masqué quand il ne servirait à rien : navigateur qui ne le permet pas (iPhone),
// ou jeu déjà en plein écran sans passer par ce bouton (installé sur l'écran d'accueil, touche F11).

import { DOM } from './dom.js';
import { getText } from './lang.js';

/**
 * Initialise le bouton
 */
export function setupFullscreenButton() {
    const button = DOM.btnFullscreen;
    const displayMode = window.matchMedia("(display-mode: fullscreen)");

    /** Adapte le texte et la visibilité du bouton (le joueur peut aussi quitter avec Échap ou le geste retour) */
    function refresh() {
        const active = !!document.fullscreenElement;
        button.hidden = !document.fullscreenEnabled || (displayMode.matches && !active);
        button.dataset.i18n = active ? "btn_fullscreen_exit" : "btn_fullscreen";   // Relu à chaque changement de langue
        button.innerText = getText(button.dataset.i18n);
    }

    button.addEventListener("click", async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        } catch (e) {
            console.warn("Plein écran refusé par le navigateur.", e);
        }
    });
    document.addEventListener("fullscreenchange", refresh);
    displayMode.addEventListener("change", refresh);
    refresh();
}
