// --- CHOIX DE LA CARTE (menu de création de partie) ---
// Un bouton avec aperçu par carte de LayoutPresets : en ajouter une la fait apparaître ici
// (nom : clé de traduction map_<identifiant>).

import { LayoutPresets } from '../data/maps.js';
import { getTileColors, parseCell } from '../data/tileTypes.js';
import { getText } from './lang.js';

/**
 * Crée l'aperçu d'une carte : une case par tuile, surélevée selon son niveau
 * @param {Array<Array>} layout : Layout de la carte
 * @return {HTMLElement} Aperçu
 */
function createPreview(layout) {
    const preview = document.createElement("span");
    preview.className = "map-preview";
    preview.setAttribute("aria-hidden", "true");
    preview.style.setProperty("--cols", Math.max(...layout.map(row => row.length)));
    layout.flat().forEach(raw => {
        const cell = parseCell(raw);
        const el = document.createElement("span");
        if (cell.active) {
            el.className = "map-cell";
            el.style.setProperty("--tile", getTileColors(cell.type).top);
            el.style.setProperty("--level", cell.height - 1);
        }
        preview.appendChild(el);
    });
    return preview;
}

/**
 * Crée le sélecteur de carte
 * @param {HTMLElement} container : Élément qui accueille les boutons
 * @param {string} selected : Carte choisie au départ (clé de LayoutPresets)
 * @param {Function} [onChange] : Appelée quand la carte change
 * @return {{get: Function, set: Function}} Contrôle du sélecteur
 */
export function createMapPicker(container, selected, onChange) {
    const buttons = Object.entries(LayoutPresets).map(([id, layout]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "map-option";
        const label = document.createElement("span");
        label.dataset.i18n = "map_" + id;
        label.innerText = getText(label.dataset.i18n);
        btn.append(createPreview(layout), label);
        btn.addEventListener("click", () => {
            set(id);
        });
        container.appendChild(btn);
        return { btn, id };
    });

    /** Met en avant la carte choisie */
    function refresh() {
        buttons.forEach(({ btn, id }) => {
            btn.classList.toggle("selected", id === selected);
            btn.setAttribute("aria-pressed", String(id === selected));
        });
    }
    refresh();

    /** Choisit une carte */
    function set(id) {
        selected = id;
        refresh();
        onChange?.();
    }

    return { get: () => selected, set };
}
