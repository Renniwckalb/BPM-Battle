// --- CARTES (forme et relief des îles) ---
// Ajouter une carte = ajouter une entrée à LayoutPresets ; GameConfig.MAP_LAYOUT choisit celle des parties.

// Carte des tutoriels et de leur combat d'entraînement (les consignes supposent une grille 3x3 d'herbe)
export const TUTORIAL_MAP = "classicLayout";

// Carte imposée par mode de jeu (mode absent = carte des règles : GameConfig.MAP_LAYOUT)
export const MODE_MAPS = {
    tutorial: TUTORIAL_MAP,
    tutorial_bpm: TUTORIAL_MAP
};

// Map de jeu
export const LayoutPresets = {
    classicLayout : generateSquareLayout(3),
    customLayout : [
        [0, 1, 1, 1, 0],
        [1, 0, 1, 0, 1],
        [1, 1, 1, 1, 1],
        [0, 1, 1, 1, 0],
        [0, 0, 1, 0, 0]
    ],
    squareLayout : generateSquareLayout(5),
    // Île sur plusieurs niveaux.
    // Format d'une cellule : 0 = vide, n = case d'herbe au niveau n,
    // "type" ou "type:n" = case d'un type (grass, meadow, stone, wood) au niveau n, ou { type, h }
    terraceLayout : [
        ["stone:3", "stone:2", 1,        "meadow", "meadow"],
        ["stone:2", 2,         1,        "grass",  0],
        [1,         1,         "meadow", 1,        1],
        ["wood",    1,         2,        "stone:2", "stone:3"],
        ["wood",    "wood",    1,        0,        "stone:2"]
    ]
};

/**
 * Génère une matrice carrée remplie de cases actives (1)
 * @param {number} size - Taille de la grille (lignes et colonnes)
 * @return {Array<Array<number>>} Matrice 2D de la grille
 */
export function generateSquareLayout(size){
    return Array(size).fill().map(() => Array(size).fill(1));
}
