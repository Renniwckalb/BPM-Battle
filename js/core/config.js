// --- PARAMÈTRES GLOBAUX DU JEU ---
export const GameConfig = {
    MAX_HP: 3,
    COST_NORMAL_ATTACK: 1,
    COST_SPECIAL_ATTACK: 3,
    MODE_BPM: false,
    BPM_TEMPO: 1000,     // Temps en millisecondes
    BPM_QUEUE_SIZE: 2,    // Délai avant impact
    LIMITED_MOVE_RANGE: false,
    MAP_LAYOUT: 'classicLayout'
};

/**
 * Met à jour la configuration globale du jeu
 * @param {Object} newSettings - Nouveaux paramètres à appliquer
 */
export function updateConfig(newSettings) {
    Object.assign(GameConfig, newSettings);
}

// Variable global pour les couleurs avec les getters des couleurs
export const ThemeColors = {
    _cache: {},
    /**
     * Vide le cache des couleurs CSS
     */
    clearCache() { this._cache = {}; },
    /**
     * Récupère la valeur d'une variable CSS avec mise en cache
     * @param {string} varName - Nom de la variable CSS
     * @param {string} fallback - Couleur par défaut si introuvable
     * @return {string} Code couleur correspondant
     */
    get(varName, fallback) {
        if (!this._cache[varName]) {
            this._cache[varName] = getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || fallback;
        }
        return this._cache[varName];
    },
    // Getters
    // Element de jeu
    get P1() { return this.get('--color-p1', '#2196F3'); },
    get P2() { return this.get('--color-p2', '#FF9800'); },
    get GRID_P1() { return this.get('--color-grid-p1', '#4CAF50'); },
    get GRID_P2() { return this.get('--color-grid-p2', '#F44336'); },
    get REACHABLE() { return this.get('--color-cell-reachable', 'rgba(33, 150, 243, 0.45)'); },
    get ATTACKED() { return this.get('--color-cell-attacked', 'rgba(255, 0, 0, 0.6)'); },
    get SELECTED() { return this.get('--color-cell-selected', 'rgba(255, 255, 255, 0.3)'); },
    get BG() { return this.get('--color-bg', '#1e1e1e'); },
    
    // Couleurs des boutons
    get BTN_PURPLE() { return this.get('--color-btn-purple', '#9C27B0'); },
    get BTN_GREEN() { return this.get('--color-btn-green', '#4CAF50'); },
    get BTN_BLUE() { return this.get('--color-btn-blue', '#2196F3'); },
    get BTN_BG() { return this.get('--color-btn-bg', '#333333'); },
    get BTN_ACTIVE_BG() { return this.get('--color-btn-active-bg', '#4CAF50'); },
    get BTN_DISABLED_BG() { return this.get('--color-btn-disabled-bg', '#555555'); },
};