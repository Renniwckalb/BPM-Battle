// --- MENU DE PERSONNALISATION ---
// Deux onglets (voir js/ui/tabs.js) :
//  - "character" : apparence du personnage (js/ui/appearanceEditor.js)
//  - "attack"    : choix de l'attaque spéciale + aperçu de sa zone sur une petite grille
// Les attaques viennent du registre SpecialAttacks : en ajouter une la fait apparaître ici.

import { DOM } from './dom.js';
import { getText } from './lang.js';
import { setupTabs } from './tabs.js';
import { SpecialAttacks, getAttackCells } from '../data/attacks.js';
import { loadProfile, saveProfile } from '../core/profile.js';
import { createAppearanceEditor } from './appearanceEditor.js';

/** Taille de la grille d'aperçu des attaques (l'attaque est centrée) */
const PREVIEW_SIZE = 3;
const DEFAULT_ATTACK = Object.keys(SpecialAttacks)[0];

/**
 * Crée le sélecteur d'attaque spéciale (boutons + grille d'aperçu)
 * @param {HTMLElement} buttonsContainer : Conteneur des boutons d'attaque
 * @param {HTMLElement} gridContainer : Conteneur de la grille d'aperçu
 * @return {{get: Function, set: Function}} Contrôle du sélecteur
 */
function createAttackPicker(buttonsContainer, gridContainer) {
    let selected = DEFAULT_ATTACK;

    // Grille d'aperçu
    gridContainer.innerHTML = "";
    gridContainer.style.setProperty("--preview-size", PREVIEW_SIZE);
    const cells = Array.from({ length: PREVIEW_SIZE * PREVIEW_SIZE }, () => {
        const cell = document.createElement("div");
        cell.className = "grid-cell";
        gridContainer.appendChild(cell);
        return cell;
    });

    // Un bouton par attaque du registre
    buttonsContainer.innerHTML = "";
    const buttons = Object.entries(SpecialAttacks).map(([id, attack]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-menu btn-green inactive";
        btn.dataset.attackId = id;
        btn.dataset.i18n = "btn_atk_" + id;
        btn.innerText = getText(btn.dataset.i18n) || attack.name;
        btn.addEventListener("click", () => set(id));
        buttonsContainer.appendChild(btn);
        return btn;
    });

    /** Colorie les cases touchées par l'attaque sélectionnée (lancée depuis le centre) */
    function refresh() {
        const n = PREVIEW_SIZE, center = Math.floor(n / 2);
        cells.forEach(c => c.classList.remove("active-atk"));
        getAttackCells({ type: "attaque_special", id: selected, col: center, row: center }, n, n)
            .forEach(({ col, row }) => cells[row * n + col].classList.add("active-atk"));
        buttons.forEach(btn => btn.classList.toggle("inactive", btn.dataset.attackId !== selected));
    }

    /**
     * Sélectionne une attaque (attaque par défaut si l'identifiant est inconnu)
     * @param {string} id : Identifiant de l'attaque
     */
    function set(id) {
        selected = SpecialAttacks[id] ? id : DEFAULT_ATTACK;
        refresh();
    }

    return { get: () => selected, set };
}

/**
 * Initialise le menu de personnalisation
 * @param {Object} nav
 * @param {Function} nav.onClose : Appelée à la fermeture du menu (retour ou sauvegarde)
 * @return {{open: Function}} Contrôle du menu
 */
export function setupPersonalization({ onClose }) {
    const tabs = setupTabs("perso");
    const attackPicker = createAttackPicker(DOM.attackTypesContainer, DOM.persoGridPreview);
    const appearanceEditor = createAppearanceEditor(DOM.appearanceOptions, DOM.avatarPreview);

    const close = () => {
        DOM.menuPersonalization.hidden = true;
        onClose();
    };

    DOM.btnBackPersoPortrait.addEventListener("click", close);
    DOM.btnBackPersoLandscape.addEventListener("click", close);
    DOM.btnSavePerso.addEventListener("click", () => {
        saveProfile({ attack: attackPicker.get(), appearance: appearanceEditor.get() });
        close();
    });

    return {
        /** Ouvre le menu avec le profil sauvegardé, sur le premier onglet */
        open() {
            const profile = loadProfile();
            DOM.menuPersonalization.hidden = false;
            tabs.select("character");
            attackPicker.set(profile.attack);
            appearanceEditor.set(profile.appearance);
        }
    };
}
