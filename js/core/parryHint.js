// --- BULLE D'AIDE DE LA PARADE (sauvegardée dans le navigateur) ---
// Au doigt, rien n'indique qu'on peut glisser sur Déplacement : une bulle le dit, jusqu'à ce que le joueur l'ait fait 2 fois.

const STORAGE_KEY = "bpm_parry_hint";
const MAX_SWIPES = 2;

let count = load();

/** @return {number} Glissements déjà faits (0 si absent ou illisible) */
function load() {
    let saved = 0;
    try { saved = parseInt(localStorage.getItem(STORAGE_KEY), 10); } catch (e) { /* stockage indisponible */ }
    return Math.max(0, Math.min(MAX_SWIPES, saved || 0));
}

/** Compte une parade choisie en glissant */
export function countParrySwipe() {
    if (count >= MAX_SWIPES) return;
    count++;
    try { localStorage.setItem(STORAGE_KEY, String(count)); } catch (e) { /* stockage indisponible */ }
}

/** @return {boolean} Vrai tant que le geste n'est pas acquis */
export const needsParryHint = () => count < MAX_SWIPES;
