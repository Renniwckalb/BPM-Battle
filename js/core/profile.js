// --- PROFIL DU JOUEUR LOCAL (sauvegardé dans le navigateur) ---
// { attack: id de l'attaque spéciale, appearance: { shape, face, cheeks, feet, accessory, color } }

import { normalizeAppearance } from '../render/character/index.js';
import { SpecialAttacks } from '../data/attacks.js';

const STORAGE_KEY = "bpm_custom_data";
const DEFAULT_ATTACK = "col";

/**
 * Lit le profil sauvegardé (avec valeurs par défaut si absent ou illisible)
 * @return {{attack: string, appearance: Object}} Profil
 */
export function loadProfile() {
    let data = {};
    try {
        data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
        console.warn("Données de personnalisation illisibles.", e);
    }
    return {
        attack: Object.hasOwn(SpecialAttacks, data.attack) ? data.attack : DEFAULT_ATTACK,
        appearance: normalizeAppearance(data.appearance)
    };
}

/**
 * Sauvegarde le profil (fusionné avec le profil existant)
 * @param {{attack?: string, appearance?: Object}} changes : Champs à modifier
 */
export function saveProfile(changes) {
    const profile = { ...loadProfile(), ...changes };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (e) {
        console.warn("Impossible de sauvegarder la personnalisation.", e);
    }
}
