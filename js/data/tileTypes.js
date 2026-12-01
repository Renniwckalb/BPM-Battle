import { ThemeColors } from '../core/config.js';

/**
 * Registre des types de cases.
 * Chaque type définit :
 *  - walkable : si la case est praticable
 *  - decor    : motif dessiné sur la face supérieure (voir js/render/island/tileDecor.js)
 *  - fallback : couleurs [dessus, clair, sombre, liseré] utilisées si le CSS ne les définit pas
 *               (variables --tile-<id>-top / -light / -dark / -lip dans css/style.css)
 * Pour ajouter un type : une entrée ici (+ éventuellement ses variables CSS et un décor).
 */
export const TileTypes = {
    grass:  { id: "grass",  walkable: true,  decor: "grass",   fallback: ["#A4C263", "#C0D470", "#8FB34A", "#7E9A45"] },
    meadow: { id: "meadow", walkable: true,  decor: "flowers", fallback: ["#B4CF6A", "#CFE08A", "#9DBB55", "#7E9A45"] },
    stone:  { id: "stone",  walkable: true,  decor: "stone",   fallback: ["#C1C8B9", "#DCE0D2", "#A9B1A3", "#818B83"] },
    wood:   { id: "wood",   walkable: true,  decor: "planks",  fallback: ["#C49A6C", "#DCB98A", "#AA7959", "#795E53"] },
    void:   { id: "void",   walkable: false, decor: null,      fallback: [] }
};

export const DEFAULT_TILE_TYPE = "grass";

/**
 * Retourne la définition d'un type (type par défaut si inconnu)
 * @param {string} typeId : Identifiant du type
 * @return {Object} Définition du type
 */
export function getTileType(typeId) {
    return TileTypes[typeId] || TileTypes[DEFAULT_TILE_TYPE];
}

/**
 * Récupère les couleurs d'un type de case (lues depuis le CSS, avec repli)
 * @param {string} typeId : Identifiant du type
 * @return {{top: string, light: string, dark: string, lip: string}} Couleurs de la case
 */
export function getTileColors(typeId) {
    const type = getTileType(typeId);
    const [top, light, dark, lip] = type.fallback;
    return {
        top:   ThemeColors.get(`--tile-${type.id}-top`, top),
        light: ThemeColors.get(`--tile-${type.id}-light`, light),
        dark:  ThemeColors.get(`--tile-${type.id}-dark`, dark),
        lip:   ThemeColors.get(`--tile-${type.id}-lip`, lip)
    };
}

/**
 * Convertit une cellule de layout en description de case.
 * Formats acceptés :
 *  - 0 / null           : pas de case
 *  - n (nombre >= 1)    : case d'herbe au niveau n (1 = sol)
 *  - "type" / "type:n"  : case d'un type donné, au niveau n (1 par défaut)
 *  - { type, h }        : forme objet
 * @param {number|string|Object|null} cell : Cellule brute du layout
 * @return {{type: string, height: number, active: boolean}} Case normalisée
 */
export function parseCell(cell) {
    let type = DEFAULT_TILE_TYPE;
    let height = 1;

    if (!cell) {
        return { type: "void", height: 0, active: false };
    } else if (typeof cell === "number") {
        height = cell;
    } else if (typeof cell === "string") {
        const [t, h] = cell.split(":");
        type = t || DEFAULT_TILE_TYPE;
        height = h ? parseInt(h, 10) : 1;
    } else if (typeof cell === "object") {
        type = cell.type || DEFAULT_TILE_TYPE;
        height = cell.h ?? cell.height ?? 1;
    }

    const def = getTileType(type);
    height = Math.max(1, Math.floor(height) || 1);
    return { type: def.id, height, active: def.walkable };
}
