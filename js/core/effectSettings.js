// --- PUISSANCE DES EFFETS : visuels, sons, vibration (sauvegardée dans le navigateur) ---
// Valeurs en % : 100 = puissance normale, 0 = désactivé. Réglage propre à chaque joueur, jamais envoyé en ligne.
// Seules les valeurs changées par le joueur sont sauvegardées. Affichage : js/ui/effectsPanel.js.

const STORAGE_KEY = "bpm_effects";
const DEFAULT = 100;

/** Valeur maximale de chaque réglage (le son ne dépasse pas 100 pour ne pas saturer) */
export const EFFECT_MAX = { visual: 200, sound: 100, vibration: 200 };

const clamp = (name, value) => Math.max(0, Math.min(EFFECT_MAX[name], Math.round(value)));

let chosen = load();
const listeners = [];

/** @return {Object<string, number>} Réglages choisis par le joueur (vide si absents ou illisibles) */
function load() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (e) {
        console.warn("Réglages des effets illisibles.", e);
    }
    return Object.fromEntries(Object.keys(EFFECT_MAX)
        .filter(name => Number.isFinite(saved?.[name]))
        .map(name => [name, clamp(name, saved[name])]));
}

/** Sauvegarde les réglages et prévient le jeu */
function update() {
    try {
        if (Object.keys(chosen).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen));
        else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
        console.warn("Impossible de sauvegarder les réglages des effets.", e);
    }
    listeners.forEach(callback => callback());
}

/**
 * @param {string} name : "visual", "sound" ou "vibration"
 * @return {number} Valeur en %
 */
export const getEffectPercent = name => chosen[name] ?? DEFAULT;

/**
 * @param {string} name : "visual", "sound" ou "vibration"
 * @return {number} Puissance (0 = désactivé, 1 = normale)
 */
export const getEffectPower = name => getEffectPercent(name) / 100;

/**
 * Change un réglage
 * @param {string} name : "visual", "sound" ou "vibration"
 * @param {number} percent : Valeur en %
 */
export function setEffectPercent(name, percent) {
    chosen = { ...chosen, [name]: clamp(name, percent) };
    update();
}

/** Remet tous les réglages à leur valeur de base */
export function resetEffects() {
    chosen = {};
    update();
}

/**
 * Appelle une fonction à chaque changement de réglage
 * @param {Function} callback : Fonction à appeler
 */
export function onEffectsChange(callback) {
    listeners.push(callback);
}

/**
 * L'appareil demande-t-il moins d'animations ? Un réglage choisi dans le jeu passe avant celui de l'appareil.
 * @return {boolean} Vrai s'il faut éviter secousses et particules
 */
export const isMotionReduced = () =>
    chosen.visual === undefined && !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Téléphone ou tablette qui sait vibrer (un PC peut proposer la fonction sans avoir de vibreur)
 * @return {boolean} Vrai si la vibration est possible
 */
export const canVibrate = () =>
    typeof globalThis.navigator?.vibrate === "function" && !!globalThis.matchMedia?.("(pointer: coarse)").matches;

/**
 * Fait vibrer l'appareil. Le navigateur ne règle pas la force du vibreur : la puissance allonge ou raccourcit la vibration.
 * @param {number[]} pattern : Durées en ms (vibration, pause, vibration...)
 */
export function vibrate(pattern) {
    const power = getEffectPower("vibration");
    if (!power || !canVibrate()) return;
    navigator.vibrate(pattern.map((ms, i) => i % 2 ? ms : Math.round(ms * power)));
}
