// --- PROFIL DU JOUEUR LOCAL (sauvegardé dans le navigateur) ---
// { attacks: ids des deux attaques spéciales, appearance: { shape, face, cheeks, feet, accessory, color } }

import { normalizeAppearance } from '../render/character/index.js';
import { normalizeAttacks } from '../data/attacks.js';

const STORAGE_KEY = "bpm_custom_data";

/**
 * Lit le profil sauvegardé (avec valeurs par défaut si absent ou illisible)
 * @return {{attacks: [string, string], appearance: Object}} Profil
 */
export function loadProfile() {
    let data = {};
    try {
        data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
        console.warn("Données de personnalisation illisibles.", e);
    }
    return {
        // Anciens profils : une seule attaque (data.attack)
        attacks: normalizeAttacks(data.attacks || [data.attack]),
        appearance: normalizeAppearance(data.appearance)
    };
}

/**
 * Sauvegarde le profil (fusionné avec le profil existant)
 * @param {{attacks?: [string, string], appearance?: Object}} changes : Champs à modifier
 */
export function saveProfile(changes) {
    const profile = { ...loadProfile(), ...changes };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (e) {
        console.warn("Impossible de sauvegarder la personnalisation.", e);
    }
}
