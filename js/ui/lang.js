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

const STORAGE_KEY = "bpm_lang";
let currentLang = "fr";

/**
 * Langue choisie lors d'une visite précédente
 * @return {string} Code de la langue ("fr" par défaut)
 */
export function getSavedLanguage() {
    let lang = null;
    try { lang = localStorage.getItem(STORAGE_KEY); } catch (e) { /* stockage indisponible */ }
    return Object.hasOwn(translations, lang) ? lang : "fr";
}

/**
 * Récupère la traduction associée à une clé pour la langue active
 * @param {string} key : Clé de traduction
 * @return {string} Texte traduit ou la clé si introuvable
 */
export function getText(key) {
    return translations[currentLang][key] || key;
}

/**
 * Indique si un texte existe dans la langue active
 * @param {string} key : Clé de traduction
 * @return {boolean} Vrai si le texte existe
 */
export const hasText = key => Object.hasOwn(translations[currentLang], key);

/**
 * Traduit une description lue par les lecteurs d'écran (aria-label)
 * @param {HTMLElement} el : Élément dont data-i18n-label contient une ou plusieurs clés, séparées par des espaces
 */
export function translateLabel(el) {
    el.setAttribute("aria-label", el.dataset.i18nLabel.split(" ").map(getText).join(", "));
}

/**
 * Met à jour tous les éléments du DOM possédant l'attribut data-i18n ou data-i18n-label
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
    document.querySelectorAll("[data-i18n-label]").forEach(translateLabel);
}

/**
 * Définit la langue active, la mémorise et actualise l'interface
 * @param {string} lang : Code de la langue ("fr", "en", "zh")
 * @return {string} Code de la langue appliquée
 */
export function setLanguage(lang) {
    currentLang = lang;
    document.documentElement.lang = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* stockage indisponible */ }
    updateAllTexts();
    return currentLang;
}
