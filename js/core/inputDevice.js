// --- APPAREIL DE JEU : doigt ou souris ---
// Sert à adapter les textes (« touche » / « clique ») et à n'afficher les touches du clavier que sur PC.
// Exposé au CSS par body[data-input="touch" | "mouse"].

const listeners = [];
let touch = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
document.body.dataset.input = touch ? "touch" : "mouse";

// PC à écran tactile : on suit le dernier pointeur utilisé
window.addEventListener("pointerdown", event => {
    const isTouch = event.pointerType !== "mouse";
    if (isTouch === touch) return;
    touch = isTouch;
    document.body.dataset.input = touch ? "touch" : "mouse";
    listeners.forEach(callback => callback());
}, true);

/** @return {boolean} Vrai si le joueur joue au doigt */
export const isTouch = () => touch;

/**
 * Appelle une fonction quand le joueur passe du doigt à la souris, ou l'inverse
 * @param {Function} callback : Fonction à appeler
 */
export function onInputDeviceChange(callback) {
    listeners.push(callback);
}
