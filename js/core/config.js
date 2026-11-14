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
    get BG() { return this.get('--color-bg', '#0B1030'); },
    get BG_DEEP() { return this.get('--color-bg-deep', '#070A22'); },
    get BG_GLOW() { return this.get('--color-bg-glow', '#232A70'); },
    get GRID_LINE() { return this.get('--color-grid-line', 'rgba(125, 243, 255, 0.07)'); },

    // Interface dessinée sur le canvas
    get SURFACE() { return this.get('--surface-strong', 'rgba(14, 19, 58, 0.92)'); },
    get SURFACE_BORDER() { return this.get('--surface-border', 'rgba(207, 200, 255, 0.28)'); },
    get TEXT() { return this.get('--text', '#F2F4FF'); },
    get HIGHLIGHT() { return this.get('--color-highlight', '#FFE9A8'); },
    get DANGER() { return this.get('--danger', '#FF7A9E'); },
    get ACCENT() { return this.get('--lavender', '#CFC8FF'); },
};
