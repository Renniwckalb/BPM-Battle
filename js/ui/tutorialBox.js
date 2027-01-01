// --- BOÎTE DE TEXTE DU TUTORIEL ---
// Consigne de l'étape, avancement, et mise en avant des éléments HTML (le canvas : js/render/tutorialOverlay.js).
//
// Les textes (js/data/lang/) acceptent deux notations :
//   {mouvement}      : nom du bouton d'action, suivi de sa touche sur PC
//   [Touche|Clique]  : premier texte au doigt, second à la souris (ils peuvent contenir {mouvement})

import { DOM } from './dom.js';
import { getText, hasText } from './lang.js';
import { formatKey } from './optionsMenu.js';
import { GameConfig } from '../core/config.js';
import { getKey } from '../core/keybinds.js';
import { isTouch } from '../core/inputDevice.js';

/**
 * Affiche un texte de tutoriel en remplaçant ses notations (voir en tête de fichier)
 * @param {HTMLElement} el : Élément à remplir
 * @param {string} text : Texte
 */
export function renderRichText(el, text) {
    el.replaceChildren();
    appendRichText(el, text);
}

/** Ajoute un texte à la suite (voir renderRichText) */
function appendRichText(el, text) {
    let last = 0;
    for (const match of text.matchAll(/\{(\w+)\}|\[([^|\]]*)\|([^\]]*)\]/g)) {
        el.append(text.slice(last, match.index));
        last = match.index + match[0].length;
        const [, action, touchText, mouseText] = match;
        if (!action) {
            appendRichText(el, isTouch() ? touchText : mouseText);
            continue;
        }
        // La parade partage le bouton de Déplacement
        const labelEl = action === "parade"
            ? DOM.btnMove.querySelector(".action-parry")
            : DOM.boutons.find(btn => btn.dataset.action === action).querySelector(".action-label");
        const name = document.createElement("span");
        name.className = "tut-action";
        const label = document.createElement("b");
        label.textContent = getText(labelEl.dataset.i18n);
        name.append(label);
        if (!isTouch()) {
            const key = document.createElement("kbd");
            key.textContent = formatKey(getKey(action));
            name.append(key);
        }
        el.append(name);
    }
    el.append(text.slice(last));
}

/**
 * Texte d'une étape selon la situation, du plus précis au plus général
 * @param {{key: string, phase: string, action: string|null}} state : Voir showTutorial
 * @return {string} Texte
 */
function getMessage({ key, phase, action }) {
    if (phase === "success") return getText("tut_success");
    if (phase === "wait") return getText("tut_wait_boom");
    const family = action?.startsWith("attaque") ? "attaque" : action;
    // Recharger se joue n'importe où : le texte _aim de l'étape, qui désigne une case, ne convient pas
    if (phase === "aim" && action === "recharge") return getText(GameConfig.MODE_BPM ? "tut_aim_recharge_bpm" : "tut_aim_recharge");
    const candidates = {
        fail: action ? [`${key}_fail`, `${key}_aim`, `tut_aim_${family}`] : [`${key}_fail`],
        aim: [`${key}_aim`, `tut_aim_${family}`]
    }[phase] || [];
    return getText(candidates.find(hasText) || key);
}

/**
 * Affiche une étape du tutoriel
 * @param {Object} state
 * @param {string} state.key : Clé du texte de l'étape
 * @param {string} state.phase : "" (consigne), "aim" (action choisie), "fail", "wait" (attente du BOOM) ou "success"
 * @param {string|null} state.action : Action choisie
 * @param {number} state.index : Numéro de l'étape
 * @param {number} state.total : Nombre d'étapes
 * @param {boolean} state.info : Simple message, un appui passe à la suite
 * @param {string|null} state.button : Bouton d'action à mettre en avant
 * @param {string|null} state.hud : Panneaux à mettre en avant ("hearts", "energy" ou "parries")
 */
export function showTutorial(state) {
    DOM.tutorialBox.hidden = false;
    DOM.tutorialBox.dataset.phase = state.phase;
    renderRichText(DOM.tutorialMessage, getMessage(state));
    renderRichText(DOM.tutorialNext, state.info ? getText("tut_continue") : "");

    DOM.tutorialSteps.replaceChildren(...Array.from({ length: state.total }, (_, i) => {
        const pip = document.createElement("i");
        const done = i < state.index || (i === state.index && state.phase === "success");
        pip.className = done ? "done" : i === state.index ? "current" : "";
        return pip;
    }));

    highlight(state.button, state.hud);
}

/** Cache la boîte et retire toutes les mises en avant */
export function hideTutorial() {
    DOM.tutorialBox.hidden = true;
    highlight(null, null);
}

/** Secoue la boîte : la dernière action ne convient pas */
export function shakeTutorial() {
    DOM.tutorialBox.classList.remove("shake");
    void DOM.tutorialBox.offsetWidth;   // Relance l'animation
    DOM.tutorialBox.classList.add("shake");
}

/**
 * Met en avant un bouton d'action et des panneaux
 * @param {string|null} action : Bouton d'action
 * @param {string|null} hud : "hearts", "energy" ou "parries"
 */
function highlight(action, hud) {
    const target = action === "parade" ? "mouvement" : action;
    DOM.boutons.forEach(btn => btn.classList.toggle("btn-tutorial-highlight", btn.dataset.action === target));
    DOM.parriesP1.classList.toggle("highlight-ui", hud === "parries");
    [DOM.heartsP1Container, DOM.heartsP2Container].forEach(el => el.classList.toggle("highlight-ui", hud === "hearts"));
    [DOM.energyP1Container, DOM.energyP2Container].forEach(el => el.classList.toggle("highlight-ui", hud === "energy"));
}
