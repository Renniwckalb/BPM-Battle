// --- TOUCHES DU CLAVIER (sauvegardées dans le navigateur) ---
// Une touche par bouton d'action (data-action dans index.html). Une touche est mémorisée par le caractère
// qu'elle produit (event.key en minuscules) : ce qui est affiché est toujours ce qui est écrit sur le clavier.

const STORAGE_KEY = "bpm_keys";

/** Actions associables, dans l'ordre de la barre en paysage (celle d'un PC) */
const ACTIONS = ["mouvement", "attaque_normale", "recharge", "attaque_special", "attaque_special2", "attaque_ultime"];

/** Touches de base selon la langue : mêmes emplacements sur le clavier (AZERTY en français, QWERTY ailleurs) */
const DEFAULT_KEYS = { fr: "azeqsd", en: "qweasd", zh: "qweasd" };

/** Touches réservées à la navigation, ou sans effet seules */
const RESERVED = new Set(["escape", "enter", "tab", "shift", "control", "alt", "altgraph", "meta", "capslock", "numlock",
    "scrolllock", "contextmenu", "dead", "process", "unidentified"]);

let language = "fr";
let customKeys = loadKeys();   // null tant que le joueur n'a rien changé : les touches suivent alors la langue
let keys = customKeys || getDefaultKeys();
const listeners = [];

/** @return {Object<string, string>} Touches de base de la langue active (action → touche) */
function getDefaultKeys() {
    const layout = DEFAULT_KEYS[language] || DEFAULT_KEYS.en;
    return Object.fromEntries(ACTIONS.map((action, i) => [action, layout[i]]));
}

/**
 * Lit les touches choisies par le joueur
 * @return {Object<string, string>|null} Action → touche (null si absentes, illisibles ou en double)
 */
function loadKeys() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (e) {
        console.warn("Touches sauvegardées illisibles.", e);
    }
    const values = ACTIONS.map(action => saved?.[action]);
    const valid = values.every(key => typeof key === "string" && key && !RESERVED.has(key)) && new Set(values).size === ACTIONS.length;
    return valid ? Object.fromEntries(ACTIONS.map((action, i) => [action, values[i]])) : null;
}

/** Applique les touches choisies (ou de base) et prévient l'interface */
function refreshKeys() {
    keys = customKeys || getDefaultKeys();
    listeners.forEach(callback => callback());
}

/** Sauvegarde les touches choisies, ou les oublie si le joueur est revenu aux touches de base */
function saveKeys() {
    try {
        if (customKeys) localStorage.setItem(STORAGE_KEY, JSON.stringify(customKeys));
        else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
        console.warn("Impossible de sauvegarder les touches.", e);
    }
}

/**
 * Adapte les touches de base à la langue. Sans effet sur les touches choisies par le joueur.
 * @param {string} lang : Code de la langue
 */
export function setKeysLanguage(lang) {
    language = lang;
    refreshKeys();
}

/**
 * Touche d'un événement clavier
 * @param {KeyboardEvent} event : Événement
 * @return {string|null} Touche, ou null si elle ne peut pas être associée à une action
 */
export function readKey(event) {
    let key = event.key.toLowerCase();
    // Saisie chinoise active : le navigateur cache le caractère, on lit la touche physique
    if (key === "process" && event.code.startsWith("Key")) key = event.code.slice(3).toLowerCase();
    return RESERVED.has(key) || /^f\d+$/.test(key) ? null : key;
}

/** @return {string[]} Actions associables, dans l'ordre de la barre */
export const getBindableActions = () => ACTIONS;

/**
 * @param {string} action : Action
 * @return {string} Touche associée
 */
export const getKey = action => keys[action];

/**
 * @param {string} key : Touche (voir readKey)
 * @return {string|undefined} Action associée
 */
export const getActionForKey = key => ACTIONS.find(action => keys[action] === key);

/**
 * Associe une touche à une action. Si une autre action l'utilise déjà, les deux touches sont échangées.
 * @param {string} action : Action
 * @param {string} key : Touche (voir readKey)
 */
export function setKey(action, key) {
    const other = getActionForKey(key);
    customKeys = { ...keys, ...(other && { [other]: keys[action] }), [action]: key };
    saveKeys();
    refreshKeys();
}

/** Remet les touches de base de la langue active */
export function resetKeys() {
    customKeys = null;
    saveKeys();
    refreshKeys();
}

/**
 * Appelle une fonction à chaque changement de touche
 * @param {Function} callback : Fonction à appeler
 */
export function onKeysChange(callback) {
    listeners.push(callback);
}
