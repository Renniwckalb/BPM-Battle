// --- AVANT UNE PARTIE EN LIGNE ---
// Résumé des règles de l'hôte pour l'invité, puis décompte chez les deux joueurs quand l'invité est prêt.

import { DOM } from './dom.js';
import { getText } from './lang.js';
import { hasRelief } from '../data/maps.js';
import { msToBpm } from '../core/tempo.js';

const yesNo = value => getText(value ? "yes" : "no");

/**
 * Lignes du résumé : seulement les règles utiles sur cette carte et dans ce mode
 * @param {Object} rules : Règles de la partie (GameConfig)
 * @return {Array<[string, string]>} Clé du nom et valeur
 */
function getRows(rules) {
    const rows = [
        ["map_title", getText("map_" + rules.MAP_LAYOUT)],
        ["label_hp", rules.MAX_HP],
        ["label_atk", rules.COST_NORMAL_ATTACK],
        ["label_spe", rules.COST_SPECIAL_ATTACK],
        ["label_ult", rules.COST_ULTIMATE],
        ["label_parries", rules.PARRIES || getText("no")],
        ["label_bpm_mode", rules.MODE_BPM ? `${msToBpm(rules.BPM_TEMPO)} BPM` : getText("no")]
    ];
    if (rules.BPM_QUEUE_SIZE > 0) rows.push(["label_bpm_queue", rules.BPM_QUEUE_SIZE]);
    rows.push(["label_move_range", yesNo(rules.LIMITED_MOVE_RANGE)]);
    if (!hasRelief(rules.MAP_LAYOUT)) return rows;

    rows.push(["label_fall_damage", yesNo(rules.FALL_DAMAGE)], ["label_height", yesNo(rules.HEIGHT_ACCURACY)]);
    if (rules.HEIGHT_ACCURACY) {
        rules.HEIGHT_ODDS.forEach(({ full, miss }, i) => rows.push([`odds_level_${i + 1}`, `${full}% · ½ ${100 - full - miss}%`]));
    }
    return rows;
}

/**
 * Affiche les règles de l'hôte à l'invité
 * @param {Object} rules : Règles de la partie
 * @param {Object} actions
 * @param {Function} actions.onReady : L'invité est prêt
 * @param {Function} actions.onLeave : L'invité quitte la salle
 */
export function showHostRules(rules, { onReady, onLeave }) {
    DOM.hostRulesList.replaceChildren(...getRows(rules).map(([key, value]) => {
        const row = document.createElement("div");
        const name = document.createElement("dt"), content = document.createElement("dd");
        name.textContent = getText(key);
        content.textContent = value;
        row.className = "setting-group";
        row.append(name, content);
        return row;
    }));
    DOM.menuMultiplayer.hidden = true;
    DOM.menuHostRules.hidden = false;
    DOM.btnHostRulesReady.onclick = () => {
        DOM.menuHostRules.hidden = true;
        onReady();
    };
    DOM.btnHostRulesLeave.onclick = onLeave;
}

const COUNTDOWN_STEP = 800;   // Durée de chaque chiffre (ms)
let countdownTimer = null;

/**
 * Affiche « 3, 2, 1 » par-dessus le menu
 * @param {string} key : Clé du texte au-dessus du chiffre
 * @param {Object} actions
 * @param {Function} actions.onStep : Appelée à chaque chiffre
 * @param {Function} actions.onEnd : Appelée à la fin
 */
export function showCountdown(key, { onStep, onEnd }) {
    cancelCountdown();
    DOM.countdownText.textContent = getText(key);
    DOM.countdown.hidden = false;
    const step = value => {
        if (value === 0) {
            cancelCountdown();
            onEnd();
            return;
        }
        DOM.countdownValue.textContent = value;
        DOM.countdownValue.classList.remove("pop");
        void DOM.countdownValue.offsetWidth;   // Relance l'animation
        DOM.countdownValue.classList.add("pop");
        onStep();
        countdownTimer = setTimeout(() => step(value - 1), COUNTDOWN_STEP);
    };
    step(3);
}

/** Arrête et cache le décompte */
export function cancelCountdown() {
    clearTimeout(countdownTimer);
    DOM.countdown.hidden = true;
}
