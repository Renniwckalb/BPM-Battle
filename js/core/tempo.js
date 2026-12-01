// --- CONVERSION DU TEMPO : millisecondes <-> BPM ---
// Le moteur travaille en millisecondes par temps (GameConfig.BPM_TEMPO) ;
// l'interface affiche et saisit des BPM (temps par minute), précis au centième.

export const TEMPO = {
    MIN_BPM: 20,     // = 3000 ms par temps
    MAX_BPM: 200,    // = 300 ms par temps
    DECIMALS: 2
};

/**
 * Arrondit un BPM à la précision de l'interface
 * @param {number} bpm : Tempo en BPM
 * @return {number} Tempo arrondi (2 chiffres après la virgule)
 */
export const roundBpm = bpm => Math.round(bpm * 10 ** TEMPO.DECIMALS) / 10 ** TEMPO.DECIMALS;

/**
 * Convertit une durée de temps (ms) en BPM
 * @param {number} ms : Durée d'un temps en millisecondes
 * @return {number} Tempo en BPM, arrondi au centième
 */
export const msToBpm = ms => roundBpm(60000 / ms);

/**
 * Convertit un tempo en BPM en durée de temps (ms)
 * @param {number} bpm : Tempo en BPM
 * @return {number} Durée d'un temps en millisecondes
 */
export const bpmToMs = bpm => 60000 / bpm;

/**
 * Texte d'affichage d'un tempo (zéros inutiles retirés : 80, 133.33, 92.5)
 * @param {number} ms : Durée d'un temps en millisecondes
 * @return {string} Ex : "80 BPM"
 */
export const formatBpm = ms => `${msToBpm(ms)} BPM`;
