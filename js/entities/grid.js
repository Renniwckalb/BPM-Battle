import Tile, { TILE_STATE } from './tile.js';
import { SpecialRules } from '../gameplay/rules.js';
import { parseCell } from '../data/tileTypes.js';
import { VIEW, projectPoint } from '../render/projection.js';
import { drawIsland } from '../render/island/index.js';
import { computeIslandDepths, ISLAND } from '../render/island/geometry.js';

export default class Grid {
    /**
     * Initialise une grille de jeu à partir d'une matrice de configuration.
     * Chaque cellule du layout peut être un nombre (niveau), une chaîne "type:niveau"
     * ou un objet { type, h } (voir parseCell dans tileTypes.js).
     * La grille est affichée en vue de face 3/4 (voir js/render/projection.js) :
     * x, y = position écran du coin haut-gauche de la case (0, 0) au niveau 0, cellSize = largeur d'une case.
     * @param {number} x : Position X sur le canvas
     * @param {number} y : Position Y sur le canvas
     * @param {number} cellSize : Largeur d'une case en pixels
     * @param {string} color : Couleur du propriétaire de la grille
     * @param {Array<Array<number|string|Object>>} layout : Matrice définissant les cases
     */
    constructor(x, y, cellSize, color, layout) {
        this.x = x;
        this.y = y;
        this.cellSize = cellSize;
        this.color = color;
        this.layout = layout;

        // Matrice
        this.rows = layout.length;
        this.cols = Math.max(...layout.map(row => row.length));
        this.maxHeight = 1;

        // États des cases (surbrillances, dégâts affichés) dans un seul bloc de mémoire, indexé par tile.ptr
        const count = this.rows * this.cols;
        const memory = new ArrayBuffer(count * 5);
        this.damages = new Float32Array(memory, 0, count);
        this.states = new Uint8Array(memory, count * 4, count);

        // Création du réseau de tuiles
        this.tiles = [];
        for (let r = 0; r < this.rows; r++) {
            let rowTiles = [];
            for (let c = 0; c < this.cols; c++) {
                const cell = parseCell(layout[r][c]);
                rowTiles.push(new Tile(c, r, cell.active, cell.type, cell.height, this));
                if (cell.active) this.maxHeight = Math.max(this.maxHeight, cell.height);
            }
            this.tiles.push(rowTiles);
        }
        this.maxDepth = computeIslandDepths(this);

        this.selectedCol = -1;
        this.selectedRow = -1;
        this.aim = null;   // Attaque en cours de visée (voir aimAt)
    }

    /**
     * Encombrement de la grille exprimé en largeurs de case, autour du point (x, y).
     * Sert au placement des grilles à l'écran.
     * @return {{left: number, right: number, up: number, down: number}} Distances (en cellSize)
     */
    getExtentUnits() {
        return {
            left: 0,
            right: this.cols,
            up: this.maxHeight * VIEW.LEVEL_RATIO + ISLAND.HEADROOM,
            down: this.rows * VIEW.ROW_RATIO + this.maxDepth
        };
    }

    /**
     * Rectangle écran occupé par l'île
     * @return {{left: number, right: number, top: number, bottom: number, groundTop: number, ground: number}} Bornes
     */
    getBounds() {
        const e = this.getExtentUnits();
        const cs = this.cellSize;
        return {
            left: this.x - e.left * cs,
            right: this.x + e.right * cs,
            top: this.y - e.up * cs,
            bottom: this.y + e.down * cs,
            groundTop: this.y - this.maxHeight * VIEW.LEVEL_RATIO * cs,
            ground: this.y + this.rows * VIEW.ROW_RATIO * cs
        };
    }

    /**
     * Récupère la tuile aux coordonnées spécifiées.
     * @param {number} col : Colonne de la tuile
     * @param {number} row : Ligne de la tuile
     * @return {Tile|null} La tuile trouvée ou null si hors limites
     */
    getTile(col, row) {
        if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
            return this.tiles[row][col];
        }
        return null;
    }

    /**
     * Centre de la face supérieure pour des coordonnées (éventuellement fractionnaires).
     * @param {number} col : Colonne (peut être interpolée)
     * @param {number} row : Ligne (peut être interpolée)
     * @param {number} [level=1] : Niveau (peut être interpolé)
     * @return {{x: number, y: number}} Point au centre de la case
     */
    getCellCenter(col, row, level = 1) {
        return projectPoint(this, col + 0.5, row + 0.5, level);
    }

    /**
     * Déclenche une animation visuelle d'attaque sur une case.
     * @param {number} col : Colonne de la case
     * @param {number} row : Ligne de la case
     */
    flashCell(col, row) {
        let tile = this.getTile(col, row);
        if (tile && tile.active) {
            this.states[tile.ptr] |= TILE_STATE.ATTACKED;
            if (tile.flashTimer) clearTimeout(tile.flashTimer);
            tile.flashTimer = setTimeout(() => {
                this.states[tile.ptr] &= ~TILE_STATE.ATTACKED;
                tile.flashTimer = null;
            }, 300);
        }
    }

    /**
     * Déclenche une animation visuelle d'attaque sur toute une colonne.
     * @param {number} col : Colonne à illuminer
     */
    flashColumn(col) {
        for (let r = 0; r < this.rows; r++) this.flashCell(col, r);
    }

    /**
     * Affiche la grille (île volante) avec ses occupants
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     * @param {Array<Player>} [entities=[]] : Entités à dessiner sur cette grille
     */
    draw(ctx, entities = []) {
        drawIsland(ctx, this, entities);
    }

    /**
     * Retourne la tuile active correspondant aux coordonnées d'un clic sur l'écran.
     * Les rangées sont testées de l'avant vers l'arrière (face du dessus + face avant) pour respecter les hauteurs.
     * @param {number} clickX : Coordonnée X du clic
     * @param {number} clickY : Coordonnée Y du clic
     * @return {Tile|null} Tuile cliquée ou null
     */
    getClickedCell(clickX, clickY) {
        const col = Math.floor((clickX - this.x) / this.cellSize);
        if (col < 0 || col >= this.cols) return null;
        for (let r = this.rows - 1; r >= 0; r--) {
            const tile = this.tiles[r][col];
            if (!tile.active) continue;
            const top = projectPoint(this, col, r, tile.height).y;
            const bottom = projectPoint(this, col, r + 1, 0).y;
            if (clickY >= top && clickY <= bottom) return tile;
        }
        return null;
    }

    /**
     * Met en surbrillance toutes les cases où le joueur peut se déplacer.
     * @param {Player} player : Joueur souhaitant se déplacer
     * @param {boolean} [own=false] : Propose aussi sa propre case (parade sur place)
     */
    highlightValidMoves(player, own = false) {
        this.clearHighlights();
        SpecialRules.getReachableCells(player).toArray().forEach(cell => this.mark(cell, TILE_STATE.REACHABLE, cell.damage));
        if (own) this.mark({ col: player.col, row: player.row }, TILE_STATE.REACHABLE);
    }

    /**
     * Marque toutes les cases actives comme cibles possibles d'une attaque.
     */
    highlightTargets() {
        this.tiles.forEach(row => row.forEach(tile => this.mark(tile, TILE_STATE.TARGETABLE)));
    }

    /**
     * Marque la zone visée (survol pendant une attaque ou un déplacement) ; liste vide pour l'effacer.
     * @param {Array<{col: number, row: number, damage?: number}>} cells : Cases visées (sans damage : dégâts de chute conservés)
     * @param {{attacker: Player|null, pointed: Tile|null, ultimate?: boolean}|null} [aim=null] : Joueur qui attaque (chances de
     *        toucher ; null pour un déplacement), attaque ultime ou non, et case sous le doigt ou la souris, dont les informations passent dans une bulle
     */
    aimAt(cells, aim = null) {
        this.aim = aim;
        this.unmark(TILE_STATE.AIMED);
        cells.forEach(cell => this.mark(cell, TILE_STATE.AIMED, cell.damage));
    }

    /**
     * Marque les cases frappées au prochain tour (attaques sur plusieurs tours) ; liste vide pour effacer.
     * @param {Array<{col: number, row: number}>} cells : Cases menacées
     */
    markThreats(cells) {
        this.unmark(TILE_STATE.THREATENED);
        cells.forEach(cell => this.mark(cell, TILE_STATE.THREATENED));
    }

    /**
     * Réinitialise toutes les surbrillances (déplacement, cibles, visée).
     */
    clearHighlights() {
        this.aim = null;
        this.unmark(TILE_STATE.REACHABLE | TILE_STATE.TARGETABLE | TILE_STATE.AIMED);
        this.damages.fill(0);
    }

    /**
     * Ajoute un état à une case active.
     * @param {{col: number, row: number}} cell : Case
     * @param {number} state : État (TILE_STATE)
     * @param {number} [damage] : Cœurs perdus sur cette case
     */
    mark({ col, row }, state, damage) {
        const tile = this.getTile(col, row);
        if (!tile?.active) return;
        this.states[tile.ptr] |= state;
        if (damage !== undefined) this.damages[tile.ptr] = damage;
    }

    /**
     * Retire un ou plusieurs états de toutes les cases.
     * @param {number} states : États à retirer (TILE_STATE, combinés avec |)
     */
    unmark(states) {
        for (let ptr = 0; ptr < this.states.length; ptr++) this.states[ptr] &= ~states;
    }
}
