// --- OUTILS DE COULEUR ---

/**
 * Convertit une couleur hexadécimale (#RGB ou #RRGGBB) en composantes
 * @param {string} hex : Couleur hexadécimale
 * @return {{r: number, g: number, b: number}|null} Composantes, ou null si le format n'est pas reconnu
 */
export function hexToRgb(hex) {
    if (typeof hex !== "string") return null;
    let h = hex.trim().replace("#", "");
    if (h.length === 3) h = h.split("").map(ch => ch + ch).join("");
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * Éclaircit (amount > 0) ou assombrit (amount < 0) une couleur
 * @param {string} hex : Couleur hexadécimale
 * @param {number} amount : Intensité entre -1 et 1
 * @return {string} Nouvelle couleur (ou la couleur d'origine si non reconnue)
 */
export function shade(hex, amount) {
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    const target = amount < 0 ? 0 : 255;
    const t = Math.min(1, Math.abs(amount));
    const mix = v => Math.round(v + (target - v) * t);
    return `rgb(${mix(rgb.r)}, ${mix(rgb.g)}, ${mix(rgb.b)})`;
}

/**
 * Ajoute une transparence à une couleur hexadécimale
 * @param {string} hex : Couleur hexadécimale
 * @param {number} alpha : Opacité entre 0 et 1
 * @return {string} Couleur rgba (ou la couleur d'origine si non reconnue)
 */
export function withAlpha(hex, alpha) {
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}
