import { parseCell } from './tileTypes.js';

// --- CARTES (forme et relief des îles) ---
// Ajouter une carte = ajouter une entrée à LayoutPresets ; GameConfig.MAP_LAYOUT choisit celle des parties.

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
    // Un escalier : sol, marche (niveau 2), sommet (niveau 3) au bord d'une chute de 2 niveaux
    // (aussi la carte de la leçon sur le relief : ses étapes, dans lessons.js, visent des cases précises)
    stairsLayout : [
        ["stone:3", "stone:2", 1],
        ["meadow",  1,         1],
        [1,         1,         "wood"]
    ],
    // Un creux au centre (départ des joueurs), un anneau de pierre, et quatre sommets en bois dans les coins
    arenaLayout : [
        ["wood:3",  "stone:2", "wood:3"],
        ["stone:2", "stone",   "stone:2"],
        ["wood:3",  "stone:2", "wood:3"]
    ]
};

/**
 * Indique si une carte a plusieurs niveaux (sinon, les règles de hauteur n'y changent rien)
 * @param {string} id : Clé de LayoutPresets
 * @return {boolean} Vrai si au moins une case est surélevée
 */
export const hasRelief = id => (LayoutPresets[id] || []).flat().some(cell => parseCell(cell).height > 1);

/**
 * Génère une matrice carrée remplie de cases actives (1)
 * @param {number} size - Taille de la grille (lignes et colonnes)
 * @return {Array<Array<number>>} Matrice 2D de la grille
 */
export function generateSquareLayout(size){
    return Array(size).fill().map(() => Array(size).fill(1));
}
