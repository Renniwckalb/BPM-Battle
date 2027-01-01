/** Règles de hauteur par défaut (voir js/gameplay/accuracy.js) */
export const HEIGHT_RULES = {
    HEIGHT_ACCURACY: true,     // Attaquer plus haut que soi peut faire moitié moins de dégâts
    // Chances en % à 1 niveau d'écart, puis à 2 ou plus : tous les dégâts (full), raté (miss), et la moitié des dégâts pour le reste.
    // Le raté n'existe pas dans les parties normales : il est gardé pour de futurs niveaux solo
    HEIGHT_ODDS: [{ full: 75, miss: 0 }, { full: 50, miss: 0 }]
};

// --- PARAMÈTRES GLOBAUX DU JEU ---
export const GameConfig = {
    MAX_HP: 3,
    COST_NORMAL_ATTACK: 1,
    COST_SPECIAL_ATTACK: 3,
    COST_ULTIMATE: 6,
    PARRIES: 0,           // Parades par joueur et par partie (0 = règle désactivée)
    MODE_BPM: false,
    BPM_TEMPO: 1000,     // Temps en millisecondes
    BPM_QUEUE_SIZE: 2,    // Délai avant impact
    LIMITED_MOVE_RANGE: false,
    FALL_DAMAGE: true,    // Descendre de 2 niveaux ou plus en un tour blesse
    ...HEIGHT_RULES,
    HEIGHT_ACCURACY: false,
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
    version: 0,   // Incrémenté à chaque vidage : invalide les rendus pré-dessinés (îles, personnages)
    /**
     * Vide le cache des couleurs CSS
     */
    clearCache() { this._cache = {}; this.version++; },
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
    get P1() { return this.get('--color-p1', '#8FB34A'); },
    get P2() { return this.get('--color-p2', '#C4707E'); },
    get GRID_P1() { return this.get('--color-grid-p1', '#8FB34A'); },
    get GRID_P2() { return this.get('--color-grid-p2', '#C4707E'); },
    get REACHABLE() { return this.get('--color-cell-reachable', 'rgba(243, 229, 194, 0.7)'); },
    get FALL() { return this.get('--color-cell-fall', 'rgba(236, 132, 58, 0.85)'); },
    get DAMAGE() { return this.get('--color-damage', '#FFF3B0'); },
    get DAMAGE_OUTLINE() { return this.get('--color-damage-outline', '#4B2A40'); },
    get ATTACKED() { return this.get('--color-cell-attacked', 'rgba(180, 108, 120, 0.85)'); },
    get SELECTED() { return this.get('--color-cell-selected', 'rgba(255, 255, 255, 0.35)'); },
    get GUARD_LIGHT() { return this.get('--guard-light', '#DCE7EE'); },
    get GUARD() { return this.get('--guard', '#8DAFCE'); },
    get GUARD_DARK() { return this.get('--guard-dark', '#5A80AB'); },
    get WOOD_LIGHT() { return this.get('--tan', '#DCB98A'); },
    get BG() { return this.get('--color-bg', '#141B3A'); },
    get SHADOW() { return this.get('--color-shadow', 'rgba(10, 12, 32, 0.35)'); },
    get OUTLINE() { return this.get('--outline', '#6B4B5B'); },

    // Interface dessinée sur le canvas
    get SURFACE() { return this.get('--surface-strong', '#F3E5C2'); },
    get SURFACE_BORDER() { return this.get('--surface-border', '#C49A6C'); },
    get TEXT() { return this.get('--text', '#5A3E46'); },
    get HIGHLIGHT() { return this.get('--color-highlight', '#EAE178'); },
    get DANGER() { return this.get('--danger', '#B46C78'); },
    get ACCENT() { return this.get('--accent', '#A4C263'); },
};
