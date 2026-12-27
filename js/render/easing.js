// --- ANIMATIONS INDÉPENDANTES DE LA FRÉQUENCE D'AFFICHAGE ---

const REFERENCE_FRAME_MS = 1000 / 60;

/**
 * Adapte un coefficient de rapprochement réglé pour 60 images/s à la durée réelle de l'image :
 * l'animation dure le même temps sur un écran à 60, 120 ou 144 Hz.
 * @param {number} k : Part de l'écart comblée par image à 60 images/s (0..1)
 * @param {number} dt : Durée de l'image (ms)
 * @return {number} Part de l'écart à combler pour cette image
 */
export const frameEase = (k, dt) => 1 - Math.pow(1 - k, dt / REFERENCE_FRAME_MS);
