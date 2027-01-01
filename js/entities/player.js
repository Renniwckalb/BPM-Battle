import { GameConfig } from '../core/config.js';
import { normalizeAttacks } from '../data/attacks.js';
import { drawCharacter, normalizeAppearance } from '../render/character/index.js';
import { frameEase } from '../render/easing.js';
import { getEffectPower } from '../core/effectSettings.js';
import { drawGuard } from '../render/guard.js';

export default class Player {
    /**
     * Crée un joueur et le place sur sa grille
     * @param {Grid} grid : Grille associée au joueur
     * @param {number} startCol : Colonne de départ
     * @param {number} startRow : Ligne de départ
     * @param {string|Object} look : Couleur du joueur, ou apparence complète { shape, face, cheeks, feet, accessory, color }
     * @param {number} [width=1] : Largeur en cases
     * @param {number} [height=1] : Hauteur en cases
     */
    constructor(grid, startCol, startRow, look, width = 1, height = 1) {
        this.grid = grid;
        this.appearance = normalizeAppearance(typeof look === "string" ? { color: look } : look);
        this.hp = GameConfig.MAX_HP;
        this.energy = 0;
        this.still = 0;        // Tours d'affilée sans bouger (usure des cases hautes, voir js/gameplay/accuracy.js)
        this.parries = GameConfig.PARRIES;   // Parades restantes (voir js/gameplay/parry.js)
        this.parrying = false;               // En garde pendant ce tour
        this.specialAttacks = normalizeAttacks();   // Boutons Spécial 1 et Spécial 2

        this.width = width;
        this.height = height;

        this.occupiedTiles = [];

        this.visualCol = startCol;
        this.visualRow = startRow;
        this.hurtUntil = 0;
        this.hpHoldUntil = 0;  // Jusque-là, les cœurs affichés ne bougent pas
        this.hurtAt = 0;       // Début du dernier coup reçu (tremblement)
        this.bounceAt = 0;     // Début du dernier rebond
        this.dodgeAt = 0;      // Début de la dernière esquive
        this.guardAt = 0;      // Début de la dernière parade
        this.guardResult = null;       // "success", "broken" ou null (rien reçu)
        this.guardPreview = false;     // Parade choisie mais pas encore jouée (écran du joueur seulement)

        this.moveRange = 1;

        this.placeAt(startCol, startRow);
    }

    /**
     * Couleur principale du joueur (celle de son apparence)
     * @return {string} Couleur
     */
    get color() { return this.appearance.color; }

    /**
     * Change l'apparence du joueur (seuls les éléments fournis sont modifiés)
     * @param {Object} changes : Éléments à changer, ex: { face: "angry" } ou { color: "#7FA8D6" }
     */
    setAppearance(changes) {
        this.appearance = normalizeAppearance({ ...this.appearance, ...changes });
    }

    /**
     * Flash blanc et tremblement du coup reçu
     * @param {number} [delay=0] : Retard (ms) : le coup renvoyé par une parade met un instant à arriver
     */
    flashDamage(delay = 0) {
        this.hurtAt = Date.now() + delay;
        this.hurtUntil = this.hurtAt + 150;
        this.hpHoldUntil = this.hurtAt;   // Les cœurs affichés attendent aussi
    }

    /** Fait rebondir l'avatar sur place */
    bounce() { this.bounceAt = Date.now(); }

    /** Fait faire un écart sur le côté à l'avatar (attaque ratée) */
    dodge() { this.dodgeAt = Date.now(); }

    /**
     * Retourne la colonne actuelle du joueur
     * @return {number} Colonne occupée
     */
    get col() { return this.occupiedTiles.length > 0 ? this.occupiedTiles[0].col : 0; }
    /**
     * Retourne la ligne actuelle du joueur
     * @return {number} Ligne occupée
     */
    get row() { return this.occupiedTiles.length > 0 ? this.occupiedTiles[0].row : 0; }

    /**
     * Positionne le joueur sur les tuiles à partir des coordonnées données
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     */
    placeAt(col, row) {
        this.occupiedTiles.forEach(tile => {
            if (tile.occupant === this) tile.occupant = null;
        });
        this.occupiedTiles = [];

        for (let r = 0; r < this.height; r++) {
            for (let c = 0; c < this.width; c++) {
                let tile = this.grid.getTile(col + c, row + r);
                if (tile) {
                    tile.occupant = this;
                    this.occupiedTiles.push(tile);
                }
            }
        }
    }

    /**
     * Vérifie si toutes les tuiles nécessaires au placement sont actives
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     * @return {boolean} Vrai si la zone est praticable
     */
    canMoveTo(col, row) {
        for (let r = 0; r < this.height; r++) {
            for (let c = 0; c < this.width; c++) {
                let tile = this.grid.getTile(col + c, row + r);
                if (!tile || !tile.active) return false;
            }
        }
        return true;
    }

    /**
     * Déplace le joueur vers les coordonnées cibles en restant dans les limites
     * @param {number} col : Colonne cible
     * @param {number} row : Ligne cible
     */
    moveTo(col, row) {
        // On empêche le joueur de déborder en bas ou à droite
        let targetCol = Math.min(col, this.grid.cols - this.width);
        let targetRow = Math.min(row, this.grid.rows - this.height);

        // Sécurité supplémentaire
        targetCol = Math.max(0, targetCol);
        targetRow = Math.max(0, targetRow);

        // On vérifie si la zone calculée est bien valide et sans trous
        if (this.canMoveTo(targetCol, targetRow)) {
            this.placeAt(targetCol, targetRow);
        }
    }

    /**
     * Fait glisser la position affichée vers la case occupée (à appeler une fois par image)
     * @param {number} dt : Durée écoulée depuis la dernière image (ms)
     */
    update(dt) {
        if (this.occupiedTiles.length === 0) return;

        const ease = frameEase(0.15, dt);
        this.visualCol += (this.col - this.visualCol) * ease;
        this.visualRow += (this.row - this.visualRow) * ease;

        // Niveau de la case la plus haute occupée (le joueur "monte" sur les cases surélevées)
        const targetLevel = Math.max(...this.occupiedTiles.map(t => t.height || 1));
        if (this.visualLevel === undefined) this.visualLevel = targetLevel;
        this.visualLevel += (targetLevel - this.visualLevel) * frameEase(0.2, dt);
    }

    /**
     * Dessine l'avatar du joueur à sa position affichée (voir update)
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique du canvas
     */
    draw(ctx) {
        if (this.occupiedTiles.length === 0) return;

        const cs = this.grid.cellSize;
        const center = this.grid.getCellCenter(
            this.visualCol + (this.width - 1) / 2,
            this.visualRow + (this.height - 1) / 2,
            this.visualLevel
        );

        // Petit saut pendant le déplacement + respiration au repos
        const moving = Math.min(1, Math.abs(this.col - this.visualCol) + Math.abs(this.row - this.visualRow));
        const now = Date.now();
        let squash = moving > 0.02 ? -0.06 : Math.sin(now / 380) * 0.04;
        const power = getEffectPower("visual");
        const dodge = (now - this.dodgeAt) / 420;
        const sidestep = dodge < 1 ? Math.sin(dodge * Math.PI) * cs * power : 0;
        const hop = Math.sin(moving * Math.PI) * cs * 0.16 + sidestep * 0.1;
        const bounce = (now - this.bounceAt) / 380;
        if (bounce < 1) squash += Math.sin(bounce * Math.PI * 3) * (1 - bounce) * 0.24 * power;
        const hit = (now - this.hurtAt) / 300;
        const tremble = hit >= 0 && hit < 1 ? Math.sin(hit * Math.PI * 7) * (1 - hit) * cs * 0.08 * power : 0;

        drawCharacter(ctx, {
            x: center.x + tremble + sidestep * 0.24,
            y: center.y,
            size: cs * 0.44 * this.width,
            appearance: this.appearance,
            hop,
            squash,
            hurt: now >= this.hurtAt && now < this.hurtUntil
        });
        drawGuard(ctx, this, center, cs, now);
    }
}
