// Liste de tout les attaques spéciaux
export const SpecialAttacks = {
    col: {
        id: "col",
        name: "Colonne",
        /**
         * Retourne toutes les cases de la colonne ciblée
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            for (let r = 0; r < gridRows; r++) {
                targets.push({ col: col, row: r });
            }
            return targets;
        }
    },
    row: {
        id: "row",
        name: "Ligne",
        /**
         * Retourne toutes les cases de la ligne ciblée
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            for (let c = 0; c < gridCols; c++) {
                targets.push({ col: c, row: row });
            }
            return targets;
        }
    },
    diag1: {
        id: "diag1",
        name: "Diagonale 1",
        /**
         * Retourne toutes les cases de la diagonale ciblés. Forme de la diagonal "\"
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            let r = row; let c = col;
            for (let i = 0; i < gridCols; i++) {
                targets.push({ col: c, row: r });
                r++;
                c++;
            }
            return targets;
        }
    },
    diag2: {
        id: "diag2",
        name: "Diagonale 2",
        /**
         * Retourne toutes les cases de la diagonale ciblés. Forme de la diagonal "/"
         * @param {number} col : Colonne ciblée
         * @param {number} row : Ligne ciblée
         * @param {number} gridCols : Nombre de colonnes de la grille
         * @param {number} gridRows : Nombre de lignes de la grille
         * @return {Array<{col: number, row: number}>} Liste des coordonnées ciblées
         */
        getTargets: (col, row, gridCols, gridRows) => {
            let targets = [];
            let r = row; let c = col;
            for (let i = 0; i < gridCols; i++) {
                targets.push({ col: c, row: r });
                r++;
                c--;
            }
            return targets;
        }
    }
};