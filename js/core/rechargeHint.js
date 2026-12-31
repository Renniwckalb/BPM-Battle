// --- BULLE D'AIDE DE LA RECHARGE (sauvegardée dans le navigateur) ---
// La bulle s'efface un peu à chaque recharge du joueur, puis ne revient plus jamais : il a compris.

const STORAGE_KEY = "bpm_recharge_hint";
const MAX_RECHARGES = 3;   // Recharges au bout desquelles la bulle a disparu

let count = load();

/** @return {number} Recharges déjà faites, de 0 à MAX_RECHARGES (0 si absent ou illisible) */
function load() {
    let saved = 0;
    try { saved = parseInt(localStorage.getItem(STORAGE_KEY), 10); } catch (e) { /* stockage indisponible */ }
    return Math.max(0, Math.min(MAX_RECHARGES, saved || 0));
}

/** Compte une recharge du joueur local */
export function countRecharge() {
    if (count >= MAX_RECHARGES) return;
    count++;
    try { localStorage.setItem(STORAGE_KEY, String(count)); } catch (e) { /* stockage indisponible */ }
}

/** @return {number} Opacité de la bulle (1 = jamais rechargé, 0 = disparue) */
export const getHintOpacity = () => 1 - count / MAX_RECHARGES;
