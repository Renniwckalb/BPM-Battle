// --- MENU DES LANGUES ---

import { DOM } from './dom.js';
import { setKeysLanguage } from '../core/keybinds.js';
import { setLanguage, getSavedLanguage, getText, flags } from './lang.js';

/**
 * Initialise le bouton et la liste des langues
 */
export function setupLangMenu() {
    const applyLanguage = lang => {
        setLanguage(lang);
        setKeysLanguage(lang);   // AZERTY ou QWERTY, tant que le joueur n'a pas choisi ses touches
        DOM.btnLang.innerText = flags[lang];
    };
    applyLanguage(getSavedLanguage());

    // Ouvrir/Fermer la liste des langues
    DOM.btnLang.addEventListener("click", () => {
        DOM.langMenu.hidden = !DOM.langMenu.hidden;
    });

    // Choisir une langue dans la liste
    DOM.langOptions.forEach(btn => {
        btn.addEventListener("click", () => {
            applyLanguage(btn.dataset.lang);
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
}
