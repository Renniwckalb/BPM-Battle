// --- MENU DES PARAMÈTRES ---
// Deux onglets : touches et effets (js/ui/effectsPanel.js). Au doigt, seuls les effets sont affichés.
// Touches du clavier : une ligne par action (js/core/keybinds.js). Cliquer sur une touche puis appuyer sur la nouvelle.
// Affiche aussi la touche de chaque action sur son bouton de combat.

import { DOM } from './dom.js';
import { getText } from './lang.js';
import { setupTabs } from './tabs.js';
import { setupEffectsPanel } from './effectsPanel.js';
import { setupFullscreenButton } from './fullscreen.js';
import { isTouch, onInputDeviceChange } from '../core/inputDevice.js';
import { getBindableActions, getKey, onKeysChange, readKey, resetKeys, setKey } from '../core/keybinds.js';

const KEY_SYMBOLS = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→" };

/**
 * Nom affiché d'une touche ou d'une combinaison
 * @param {string} key : Touche (voir readKey)
 * @return {string} Ex : "A", "↑", "Espace", "Maj + A"
 */
export function formatKey(key) {
    const combo = key.match(/^(ctrl|alt|shift)\+(.+)$/);
    if (combo) return `${combo[1] === "shift" ? getText("key_shift") : combo[1] === "ctrl" ? "Ctrl" : "Alt"} + ${formatKey(combo[2])}`;
    return key === " " ? getText("key_space") : KEY_SYMBOLS[key] || key.toUpperCase();
}

/**
 * Initialise le menu des paramètres
 * @param {Object} nav
 * @param {Function} nav.onClose : Appelée à la fermeture du menu
 * @return {{open: Function}} Contrôle du menu
 */
export function setupOptionsMenu({ onClose }) {
    let listening = null;   // Action dont on attend la nouvelle touche

    // Une ligne par action, avec le nom et l'icône de son bouton de combat
    const rows = getBindableActions().map(action => {
        // La parade n'a pas son propre bouton : c'est la pastille du bouton Déplacement
        const source = action === "parade" ? DOM.parryBadge : DOM.boutons.find(btn => btn.dataset.action === action);
        const row = document.createElement("div");
        row.className = "key-row";
        const label = document.createElement("span");
        label.className = "key-label";
        label.dataset.i18n = action === "parade" ? "action_parry" : source.querySelector(".action-label").dataset.i18n;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "key-button";
        button.addEventListener("click", () => {
            listening = listening === action ? null : action;
            refresh();
        });
        row.append(source.querySelector(".action-icon").cloneNode(true), label, button);
        DOM.keyList.appendChild(row);

        const hint = document.createElement("kbd");
        hint.className = "key-hint";
        hint.setAttribute("aria-hidden", "true");
        source.appendChild(hint);
        return { action, source, label, button, hint };
    });

    /** Met à jour les touches du menu et des boutons de combat */
    function refresh() {
        rows.forEach(({ action, source, label, button, hint }) => {
            const key = formatKey(getKey(action));
            const waiting = listening === action;
            label.innerText = getText(label.dataset.i18n);
            button.innerText = waiting ? getText("key_press") : key;
            button.classList.toggle("listening", waiting);
            button.setAttribute("aria-label", `${label.innerText} : ${button.innerText}`);
            hint.innerText = key.replace(`${getText("key_shift")} + `, "⇧").replaceAll(" + ", "+");
            source.setAttribute("aria-keyshortcuts", key);
        });
    }

    // Capture : la touche choisie ne doit rien déclencher d'autre
    window.addEventListener("keydown", event => {
        if (!listening || event.metaKey) return;
        const key = readKey(event);
        if (!key && event.key !== "Escape") return;   // Touche réservée, ou Ctrl, Alt, Maj seules : on attend la suite
        event.preventDefault();
        event.stopPropagation();
        const action = listening;
        listening = null;
        if (key) setKey(action, key);
        else refresh();
    }, true);

    setupFullscreenButton();
    const effectsPanel = setupEffectsPanel();
    const tabs = setupTabs("options", {
        onChange: name => {
            listening = null;
            refresh();
            DOM.btnResetKeys.hidden = name !== "keys";
            DOM.btnResetEffects.hidden = name !== "effects";
            if (name === "effects") effectsPanel.refresh();
        }
    });

    // PC à écran tactile : les touches disparaissent au doigt et reviennent à la souris (onglets masqués par css/menus.css)
    onInputDeviceChange(() => {
        if (isTouch() && tabs.current() === "keys") tabs.select("effects");
    });

    onKeysChange(refresh);
    DOM.btnResetKeys.addEventListener("click", () => {
        listening = null;
        resetKeys();
    });
    DOM.btnBackOptions.addEventListener("click", () => {
        listening = null;
        refresh();
        DOM.menuOptions.hidden = true;
        onClose();
    });
    refresh();

    return {
        open() {
            DOM.menuOptions.hidden = false;
            tabs.select(isTouch() ? "effects" : "keys");   // Au doigt, les touches du clavier ne servent pas
        }
    };
}
