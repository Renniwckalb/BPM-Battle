// --- POINTS DE VIE EN CŒURS ---

/**
 * Écrit un nombre de cœurs, demi-cœurs compris
 * @param {number} hearts : Nombre de cœurs (multiple de 0.5)
 * @return {string} Ex : "2", "½", "1½"
 */
export function formatHearts(hearts) {
    const whole = Math.floor(hearts);
    const half = hearts % 1 ? "½" : "";
    return whole || !half ? whole + half : half;
}
