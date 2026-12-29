// --- RÈGLES DE LA PARTIE (menu de création de partie) ---
// Préréglages (GamePresets) ou règles personnalisées saisies dans le formulaire.

import { DOM } from './dom.js';
import { createMapPicker } from './mapPicker.js';
import { GameConfig } from '../core/config.js';
import { GamePresets } from '../data/presets.js';
import { TEMPO, msToBpm, bpmToMs, roundBpm } from '../core/tempo.js';

let mapPicker = null;

/** Boutons de préréglage : nom → préréglage appliqué (null = règles personnalisées) */
const PRESET_BUTTONS = () => [
    { btn: DOM.btnPreset1, preset: GamePresets.classique },
    { btn: DOM.btnPreset2, preset: GamePresets.bpmRapide },
    { btn: DOM.btnCustomRules, preset: null }
];

/**
 * Lit un entier dans un champ et le borne
 * @param {HTMLInputElement} input : Champ
 * @param {number} min : Minimum
 * @param {number} max : Maximum
 * @param {number} fallback : Valeur si le champ est vide ou invalide
 * @return {number} Valeur bornée
 */
function readInt(input, min, max, fallback) {
    const value = parseInt(input.value, 10);
    return Math.max(min, Math.min(max, isNaN(value) ? fallback : value));
}

/**
 * Lit le tempo saisi en BPM (2 chiffres après la virgule) et le convertit en ms pour le moteur
 * @param {HTMLInputElement} input : Champ du tempo
 * @param {number} fallbackBpm : Valeur si le champ est vide ou invalide
 * @return {number} Durée d'un temps en millisecondes
 */
function readTempo(input, fallbackBpm) {
    const value = parseFloat(String(input.value).replace(",", "."));
    const bpm = roundBpm(Math.max(TEMPO.MIN_BPM, Math.min(TEMPO.MAX_BPM, isNaN(value) ? fallbackBpm : value)));
    input.value = bpm;
    return bpmToMs(bpm);
}

/**
 * Récupère et valide l'ensemble des paramètres saisis par l'utilisateur
 * @return {Object} Objet de configuration nettoyé et borné
 */
export function getSettingsFromUI() {
    return {
        MAX_HP: readInt(DOM.settingHp, 1, 10, 3),
        COST_NORMAL_ATTACK: readInt(DOM.settingAtk, 0, 5, 1),
        COST_SPECIAL_ATTACK: readInt(DOM.settingSpe, 0, 10, 3),
        COST_ULTIMATE: readInt(DOM.settingUlt, 0, 20, 6),
        MODE_BPM: DOM.bpmCheckbox.checked,
        BPM_TEMPO: readTempo(DOM.bpmTempo, 80),
        BPM_QUEUE_SIZE: readInt(DOM.bpmQueueSize, 0, 4, 2),
        BPM_QUEUE_DETAILED: DOM.bpmQueueDetailed.checked,
        LIMITED_MOVE_RANGE: DOM.moveRangeCheckbox.checked,
        FALL_DAMAGE: DOM.fallDamageCheckbox.checked,
        MAP_LAYOUT: mapPicker.get()
    };
}

/**
 * Applique les valeurs d'un préréglage aux champs du formulaire
 * @param {Object} preset : Préréglage de règles à charger
 */
function applyPresetToUI(preset) {
    DOM.settingHp.value = preset.MAX_HP;
    DOM.settingAtk.value = preset.COST_NORMAL_ATTACK;
    DOM.settingSpe.value = preset.COST_SPECIAL_ATTACK;
    DOM.settingUlt.value = preset.COST_ULTIMATE;
    DOM.bpmCheckbox.checked = preset.MODE_BPM;
    DOM.bpmTempo.value = msToBpm(preset.BPM_TEMPO);
    DOM.bpmQueueSize.value = preset.BPM_QUEUE_SIZE;
    DOM.bpmQueueDetailed.checked = preset.BPM_QUEUE_DETAILED || false;
    DOM.moveRangeCheckbox.checked = preset.LIMITED_MOVE_RANGE || false;
    DOM.fallDamageCheckbox.checked = preset.FALL_DAMAGE;

    // Met à jour les champs dépendants
    DOM.bpmCheckbox.dispatchEvent(new Event("change"));
    DOM.bpmQueueSize.dispatchEvent(new Event("input"));
}

/**
 * Met en avant le bouton de préréglage sélectionné
 * @param {HTMLElement} selectedBtn : Bouton sélectionné
 */
function highlightPreset(selectedBtn) {
    PRESET_BUTTONS().forEach(({ btn }) => btn.classList.toggle("inactive", btn !== selectedBtn));
}

/**
 * Initialise les boutons de préréglage et les champs dépendants du formulaire de règles
 */
export function setupRulesSettings() {
    mapPicker = createMapPicker(DOM.mapOptions, GameConfig.MAP_LAYOUT);

    PRESET_BUTTONS().forEach(({ btn, preset }) => {
        btn.addEventListener("click", () => {
            if (preset) {
                applyPresetToUI(preset);
                DOM.customRulesContainer.hidden = true;
                highlightPreset(btn);
                return;
            }
            // Règles personnalisées : ouvre / ferme le formulaire (replié, ses valeurs restent celles de la partie)
            DOM.customRulesContainer.hidden = !DOM.customRulesContainer.hidden;
            highlightPreset(btn);
        });
    });

    // Option « pile détaillée » visible seulement s'il y a une pile
    DOM.bpmQueueSize.addEventListener("input", e => {
        DOM.bpmQueueDetailedContainer.hidden = (parseInt(e.target.value, 10) || 0) === 0;
    });

    // Paramètres avancés du mode BPM
    DOM.bpmCheckbox.addEventListener("change", e => {
        DOM.bpmSettings.hidden = !e.target.checked;
    });
}
