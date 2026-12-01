// --- ÉDITEUR D'APPARENCE (menu de personnalisation) ---
// Génère une rangée de choix par module du personnage (forme, visage, accessoire, couleur)
// à partir des registres de js/render/character : ajouter une forme / un visage / un accessoire
// dans son registre le fait apparaître ici automatiquement.

import { BodyShapes, Faces, Accessories, CharacterColors, drawCharacter, normalizeAppearance } from '../render/character/index.js';
import { getText } from './lang.js';

/** Rangées de l'éditeur : clé de l'apparence, clé de traduction du titre, options */
const ROWS = [
    { key: "shape", label: "perso_shape", options: () => Object.keys(BodyShapes) },
    { key: "face", label: "perso_face", options: () => Object.keys(Faces) },
    { key: "accessory", label: "perso_accessory", options: () => Object.keys(Accessories) },
    { key: "color", label: "perso_color", options: () => CharacterColors }
];

/**
 * Dessine un personnage centré dans un canvas (aperçu)
 * @param {HTMLCanvasElement} canvas : Canvas cible
 * @param {Object} appearance : Apparence à dessiner
 * @param {number} [t=0] : Temps pour les animations (0 = figé)
 */
function renderPreview(canvas, appearance, t = 0) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const size = Math.min(w, h) * 0.56;
    const bob = t ? Math.sin(t / 380) * 0.04 : 0;
    drawCharacter(ctx, { x: w / 2, y: h * 0.86, size, appearance, squash: bob, t: t || 1000 });
}

/**
 * Crée l'éditeur d'apparence
 * @param {HTMLElement} container : Élément qui accueille les rangées de choix
 * @param {HTMLCanvasElement} preview : Canvas de l'aperçu animé
 * @return {{get: Function, set: Function, refreshLabels: Function}} Contrôle de l'éditeur
 */
export function createAppearanceEditor(container, preview) {
    let current = normalizeAppearance();
    const chips = [];
    const labels = [];

    ROWS.forEach(row => {
        const section = document.createElement("div");
        section.className = "look-row";
        const title = document.createElement("span");
        title.className = "look-row-title";
        title.dataset.i18n = row.label;
        labels.push(title);
        const list = document.createElement("div");
        list.className = "look-options";

        row.options().forEach(value => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = row.key === "color" ? "look-chip look-swatch" : "look-chip";
            btn.setAttribute("aria-label", `${row.key}: ${value}`);
            if (row.key === "color") {
                btn.style.setProperty("--swatch", value);
            } else {
                btn.appendChild(document.createElement("canvas"));
            }
            btn.addEventListener("click", () => {
                current = normalizeAppearance({ ...current, [row.key]: value });
                refresh();
            });
            chips.push({ btn, key: row.key, value });
            list.appendChild(btn);
        });

        section.append(title, list);
        container.appendChild(section);
    });

    /** Met à jour la sélection et les miniatures (chaque miniature montre l'option sur l'apparence actuelle) */
    function refresh() {
        chips.forEach(({ btn, key, value }) => {
            btn.classList.toggle("selected", current[key] === value);
            const canvas = btn.querySelector("canvas");
            if (canvas) renderPreview(canvas, { ...current, [key]: value });
        });
    }

    /** Traduit les titres des rangées */
    function refreshLabels() {
        labels.forEach(el => { el.innerText = getText(el.dataset.i18n) || el.dataset.i18n; });
    }

    // Aperçu animé, uniquement quand il est visible
    const loop = () => {
        if (preview.offsetParent !== null) renderPreview(preview, current, Date.now());
        requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    refreshLabels();

    return {
        get: () => ({ ...current }),
        set(appearance) {
            current = normalizeAppearance(appearance);
            refresh();
        },
        refreshLabels
    };
}
