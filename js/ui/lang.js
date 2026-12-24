// --- LANGUES DE L'INTERFACE ---
// Un fichier de textes par langue dans js/data/lang/. Ajouter une langue = ajouter son fichier,
// l'importer ici, et l'ajouter au menu des langues (index.html).

import fr from '../data/lang/fr.js';
import en from '../data/lang/en.js';
import zh from '../data/lang/zh.js';

const translations = { fr, en, zh };

export const flags = {
    fr: "🇫🇷",
    en: "🇬🇧",
    zh: "🇨🇳"
};

let currentLang = "fr";

/**
 * Récupère la traduction associée à une clé pour la langue active
 * @param {string} key : Clé de traduction
 * @return {string} Texte traduit ou la clé si introuvable
 */
export function getText(key) {
    return translations[currentLang][key] || key;
}

/**
 * Met à jour tous les éléments du DOM possédant l'attribut data-i18n
 */
function updateAllTexts() {
    document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.getAttribute("data-i18n");
        if (translations[currentLang][key]) {
            if (el.tagName === "INPUT" && el.placeholder) {
                el.placeholder = translations[currentLang][key];
            } else {
                el.innerText = translations[currentLang][key];
            }
        }
    });
}

/**
 * Définit la langue active et actualise l'interface
 * @param {string} lang : Code de la langue ("fr", "en", "zh")
 * @return {string} Code de la langue appliquée
 */
export function setLanguage(lang) {
    currentLang = lang;
    updateAllTexts();
    return currentLang;
}
