// --- PLACE PRISE PAR LE HUD HTML ---
// Mesure les éléments HTML autour desquels les îles sont placées.

import { LAYOUT } from './layout.js';

/**
 * Crée un élément invisible placé sous l'encoche de l'écran (safe-area) pour en mesurer la hauteur
 * @return {HTMLElement} Sonde (offsetTop = hauteur de l'encoche)
 */
function createSafeAreaProbe() {
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;left:0;top:env(safe-area-inset-top, 0px);width:0;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    return probe;
}

export default class HudSpace {
    constructor() {
        this.bar = document.getElementById("ui-container");
        this.stats = ["stats-p1", "stats-p2"].map(id => document.getElementById(id)).filter(Boolean);
        this.tutorialBox = document.getElementById("tutorial-box");
        this.safeArea = createSafeAreaProbe();
    }

    /**
     * Appelle une fonction quand le HUD change de taille (boîte du tutoriel qui apparaît,
     * texte plus long, barre d'actions ou panneaux de vie qui changent de format)
     * @param {Function} callback : Fonction à appeler
     */
    onResize(callback) {
        const observer = new ResizeObserver(callback);
        [this.bar, this.tutorialBox, ...this.stats].forEach(el => el && observer.observe(el));
        // Le panneau adverse glisse sous la boîte du tutoriel : sa place n'est connue qu'à l'arrivée
        this.stats.forEach(el => el.addEventListener("transitionend", e => {
            if (e.target === el && e.propertyName === "top") callback();
        }));
    }

    /**
     * Mesure l'espace occupé par le HUD HTML (en pixels CSS)
     * @param {number} W : Largeur de l'écran
     * @param {number} H : Hauteur de l'écran
     * @return {{top: number, bottom: number, right: number}} Première et dernière lignes libres, largeur réservée à droite
     */
    measure(W, H) {
        const { bar, stats, tutorialBox, safeArea } = this;
        const { MARGIN, SPACING } = LAYOUT;

        // Haut : encoche de l'écran, ou dessous de la boîte du tutoriel (offsetTop ignore son animation d'entrée)
        let top = Math.max(MARGIN, safeArea.offsetTop);
        if (tutorialBox && !tutorialBox.hidden) top = Math.max(top, tutorialBox.offsetTop + tutorialBox.offsetHeight + SPACING);

        // Bas : juste au-dessus de la barre d'actions
        const bottom = bar && bar.offsetHeight ? bar.offsetTop - SPACING : H - 150;

        // Droite : colonne des panneaux de vie
        const lefts = stats.filter(el => el.offsetWidth).map(el => el.getBoundingClientRect().left);
        const right = lefts.length ? Math.max(0, W - Math.min(...lefts) + SPACING - MARGIN) : 0;

        return { top, bottom, right };
    }
}
