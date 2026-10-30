// --- PARAMÈTRES GLOBAUX DU JEU ---
export const GameConfig = {
    MAX_HP: 3,
    COST_NORMAL_ATTACK: 1,
    COST_SPECIAL_ATTACK: 3,
    MODE_BPM: false,
    BPM_TEMPO: 1000,     // Temps en millisecondes
    BPM_QUEUE_SIZE: 2,    // Délai avant impact
    LIMITED_MOVE_RANGE: false // Distance limité
};

// Mettre à jour la configuration
export function updateConfig(newSettings) {
    Object.assign(GameConfig, newSettings);
}

// Variable global pour les couleurs
export const ThemeColors = {
    get P1() { return this.get('--color-p1', '#2196F3'); },
    get P2() { return this.get('--color-p2', '#FF9800'); },
    get GRID_P1() { return this.get('--color-grid-p1', '#4CAF50'); },
    get GRID_P2() { return this.get('--color-grid-p2', '#F44336'); },
    get REACHABLE() { return this.get('--color-cell-reachable', 'rgba(33, 150, 243, 0.45)'); },
    get ATTACKED() { return this.get('--color-cell-attacked', 'rgba(255, 0, 0, 0.6)'); },
    get SELECTED() { return this.get('--color-cell-selected', 'rgba(255, 255, 255, 0.3)'); },

    get(varName, fallback) {
        return getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || fallback;
    }
};