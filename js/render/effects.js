// --- EFFETS DE JEU : particules, chiffres volants, secousse, sons ---
// Purement visuel : les règles (js/gameplay/combat.js) signalent ce qui se passe, rien ici ne modifie la partie.
// Puissance réglable par le joueur : js/core/effectSettings.js.
// Les positions sont en largeurs de case par rapport à la grille : les effets suivent l'île si elle est replacée.

import { ThemeColors } from '../core/config.js';
import { formatHearts } from '../core/hearts.js';
import { getText } from '../ui/lang.js';
import { getEffectPower, isMotionReduced, vibrate } from '../core/effectSettings.js';

const LANDING_DELAY = 170;    // Le personnage met ce temps à glisser jusqu'à sa case (ms)
const REFLECT_DELAY = 200;    // Le coup renvoyé met ce temps à traverser l'écran (ms)
const MAX_ITEMS = 400;
const DUST = ["#F3E5C2", "#DCB98A", "#C49A6C"];
const DEBRIS = ["#C0D470", "#8FB34A", "#AA7959"];
const SPARKS = ["#FFF3B0", "#EAE178", "#FFD84D"];
const SHIELD_SPARKS = ["#8DAFCE", "#DCE7EE", "#F3E5C2"];
const SPLINTERS = ["#8DAFCE", "#5A80AB", "#DCB98A"];

const rand = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.floor(Math.random() * list.length)];
/** Taille des effets : grandit moins vite que la puissance, pour rester lisible */
const getScale = () => Math.sqrt(getEffectPower("visual"));

export class Effects {
    constructor() {
        this.audio = null;         // AudioManager (donné par le moteur)
        this.localPlayer = null;   // Joueur de cet écran : lui seul voit et entend ses recharges
        this.items = [];
        this.shakePower = 0;
        this.topLimit = 0;         // Première ligne visible sous la boîte du tutoriel (donnée par le Renderer)
    }

    /** Oublie tous les effets en cours (nouvelle partie, retour au menu) */
    clear() {
        this.items = [];
        this.shakePower = 0;
    }

    // --- Événements de jeu ---

    /**
     * Recharge : étincelles et note de plus en plus aiguë avec l'énergie.
     * Rien pour l'adversaire : son énergie est une information cachée.
     * @param {Player} player : Joueur qui recharge
     */
    recharge(player) {
        if (player !== this.localPlayer) return;
        const at = this.anchor(player.grid, player.col, player.row);
        player.bounce();
        this.audio?.playCharge(player.energy);
        this.ring(at, ThemeColors.HIGHLIGHT, 0.75);
        this.burst(at, 12, () => ({
            x: at.x + rand(-0.4, 0.4), y: at.y + rand(-0.05, 0.15), vx: rand(-0.15, 0.15), vy: rand(-1.7, -0.8),
            gravity: 0, size: rand(0.035, 0.07), life: rand(420, 750), color: pick(SPARKS)
        }));
        this.text(at, "+1", ThemeColors.DAMAGE);
    }

    /**
     * Déplacement : poussière à l'arrivée
     * @param {Player} player : Joueur qui s'est déplacé
     */
    move(player) {
        const at = this.anchor(player.grid, player.col, player.row);
        this.audio?.play("move");
        this.burst(at, 8, () => {
            const side = Math.random() < 0.5 ? -1 : 1;
            return {
                x: at.x + side * rand(0.1, 0.25), y: at.y + rand(0, 0.1), vx: side * rand(0.4, 1.1), vy: rand(-0.5, -0.1),
                gravity: 0.6, size: rand(0.04, 0.08), life: rand(260, 480), color: pick(DUST), delay: LANDING_DELAY
            };
        });
    }

    /**
     * Attaque qui frappe des cases : onde et débris sur chacune
     * @param {Grid} grid : Grille frappée
     * @param {Array<{col: number, row: number}>} cells : Cases frappées
     * @param {string} sound : "strike" (joueur touché), "parry" (coup paré) ou "whoosh" (rien touché)
     * @param {string} [type] : Type de l'attaque qui arrive ce tour (absent si elle continue seulement) : son propre aux spéciales et à l'ultime
     */
    strike(grid, cells, sound, type) {
        const hits = cells.filter(c => grid.getTile(c.col, c.row)?.active);
        if (!hits.length) return;
        this.audio?.play(sound);
        if (type === "attaque_special") this.audio?.play("special");
        if (type === "attaque_ultime") this.audio?.play("ultimate");
        hits.forEach(({ col, row }) => {
            const at = this.anchor(grid, col, row);
            this.ring(at, ThemeColors.DAMAGE, 0.6);
            this.burst(at, hits.length > 5 ? 4 : 7, () => ({
                x: at.x + rand(-0.25, 0.25), y: at.y, vx: rand(-1, 1), vy: rand(-2.1, -0.9),
                gravity: 5, size: rand(0.035, 0.075), life: rand(350, 600), color: pick(DEBRIS)
            }));
        });
    }

    /**
     * Dégâts reçus : éclats, chiffre volant et secousse (plus forts sur un coup fatal)
     * @param {Player} player : Joueur touché
     * @param {number} damage : Cœurs perdus
     * @param {string} [cause] : "fall" (à l'arrivée du saut) ou "reflect" (à l'arrivée du coup renvoyé)
     * @return {number} Retard de la blessure à l'écran (ms) : celui du coup renvoyé
     */
    damage(player, damage, cause) {
        const delay = cause === "fall" ? LANDING_DELAY : cause === "reflect" ? REFLECT_DELAY : 0;
        const dead = player.hp <= 0;
        const at = this.anchor(player.grid, player.col, player.row);
        const colors = [player.color, player.color, ThemeColors.DAMAGE, "#FFFFFF"];
        const hurt = () => {
            this.audio?.play(dead ? "death" : "hurt");
            this.shakePower = Math.max(this.shakePower, (dead ? 14 : 4 + damage * 3) * getEffectPower("visual"));
            // Téléphone : vibration quand c'est ce joueur qui prend le coup
            if (player === this.localPlayer) vibrate(dead ? [60, 40, 120] : [50]);
        };
        const reflected = cause === "reflect";
        if (reflected) setTimeout(hurt, delay);
        else hurt();
        this.burst(at, dead ? 34 : 14, () => {
            const angle = rand(0, Math.PI * 2), speed = rand(0.8, dead ? 3.4 : 2.2);
            return {
                x: at.x, y: at.y - 0.25, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
                gravity: 4, size: rand(0.04, dead ? 0.12 : 0.09), life: rand(380, dead ? 1000 : 650), color: pick(colors), delay
            };
        });
        this.text(at, `−${formatHearts(damage)}`, ThemeColors.DAMAGE, delay);
        return reflected ? delay : 0;
    }

    /**
     * Attaque ratée à cause de la hauteur : le joueur visé fait un écart, et un mot s'envole au-dessus de lui
     * @param {Player} player : Joueur qui échappe au coup
     */
    miss(player) {
        player.dodge();
        this.text(this.anchor(player.grid, player.col, player.row), getText("miss"), ThemeColors.SURFACE);
    }

    /**
     * Parade : le bouclier se ferme autour du joueur (dessiné avec lui, voir Player.draw)
     * @param {Player} player : Joueur qui pare
     */
    guard(player) {
        player.guardAt = Date.now();
        player.guardResult = null;
    }

    /**
     * Parade réussie : éclat sur le bouclier, et le coup repart vers l'attaquant
     * @param {Player} player : Joueur qui a paré
     * @param {Player|null} attacker : Joueur qui reçoit son propre coup (null = coup seulement bloqué)
     */
    parry(player, attacker) {
        player.guardResult = "success";
        const at = this.anchor(player.grid, player.col, player.row);
        this.ring(at, ThemeColors.GUARD_LIGHT, 0.95);
        this.burst(at, 16, () => {
            const angle = rand(0, Math.PI * 2), speed = rand(0.9, 2.2);
            return {
                x: at.x, y: at.y - 0.3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                gravity: 1, size: rand(0.04, 0.085), life: rand(300, 560), color: pick(SHIELD_SPARKS)
            };
        });
        if (!attacker) {
            this.text(at, getText("parry_block"), ThemeColors.GUARD_LIGHT);
            return;
        }
        const to = this.anchor(attacker.grid, attacker.col, attacker.row);
        this.add({ kind: "bolt", grid: at.grid, x: at.x, y: at.y - 0.3, to: { ...to, y: to.y - 0.3 }, life: REFLECT_DELAY + 60 });
        this.text(at, getText("parry"), ThemeColors.GUARD_LIGHT);   // Après la comète, pour passer devant
    }

    /**
     * Parade brisée par un ultime
     * @param {Player} player : Joueur dont la parade a cédé
     */
    guardBreak(player) {
        player.guardResult = "broken";
        const at = this.anchor(player.grid, player.col, player.row);
        this.burst(at, 18, () => ({
            x: at.x + rand(-0.35, 0.35), y: at.y - rand(0, 0.7), vx: rand(-1.6, 1.6), vy: rand(-1.8, 0.2),
            gravity: 5, size: rand(0.06, 0.12), life: rand(450, 800), color: pick(SPLINTERS)
        }));
        this.text({ ...at, y: at.y - 0.35 }, getText("parry_broken"), ThemeColors.GUARD);
    }

    // --- Création ---

    /**
     * Point au centre d'une case, en largeurs de case par rapport à la grille
     * @param {Grid} grid : Grille
     * @param {number} col : Colonne
     * @param {number} row : Ligne
     * @return {{grid: Grid, x: number, y: number}} Point d'ancrage
     */
    anchor(grid, col, row) {
        const cs = grid.cellSize || 1;
        const p = grid.getCellCenter(col, row, grid.getTile(col, row)?.height || 1);
        return { grid, x: (p.x - grid.x) / cs, y: (p.y - grid.y) / cs };
    }

    /**
     * Ajoute un élément (les plus anciens disparaissent s'il y en a trop)
     * @param {Object} item : Élément { kind, grid, x, y, life, delay... }
     */
    add(item) {
        const scale = getScale();
        if (!scale) return;   // Effets visuels désactivés
        this.items.push({ age: -(item.delay || 0), scale, ...item });
        if (this.items.length > MAX_ITEMS) this.items.splice(0, this.items.length - MAX_ITEMS);
    }

    /** Particules (create() décrit chacune ; vitesses en cases par seconde) */
    burst({ grid }, count, create) {
        if (isMotionReduced()) return;
        const total = Math.round(count * getEffectPower("visual"));
        for (let i = 0; i < total; i++) this.add({ kind: "particle", grid, ...create() });
    }

    /** Onde qui s'élargit sur la case */
    ring({ grid, x, y }, color, radius) {
        this.add({ kind: "ring", grid, x, y, color, radius, life: 340 });
    }

    /** Chiffre qui s'envole au-dessus du personnage */
    text({ grid, x, y }, label, color, delay = 0) {
        this.add({ kind: "text", grid, x, y: y - 0.75, label, color, delay, life: 850 });
    }

    // --- Affichage ---

    /**
     * Décalage de la secousse pour cette image (à appeler une fois par image)
     * @param {number} dt : Durée écoulée depuis la dernière image (ms)
     * @return {{x: number, y: number}} Décalage en pixels
     */
    getShake(dt) {
        this.shakePower *= Math.exp(-dt / 90);
        if (this.shakePower < 0.4 || isMotionReduced()) return { x: 0, y: 0 };
        return { x: rand(-1, 1) * this.shakePower, y: rand(-1, 1) * this.shakePower * 0.7 };
    }

    /**
     * Fait avancer et dessine les effets
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique
     * @param {number} dt : Durée écoulée depuis la dernière image (ms)
     */
    draw(ctx, dt) {
        if (!this.items.length) return;
        this.items.forEach(item => { item.age += dt; });
        this.items = this.items.filter(item => item.age < item.life);
        ctx.save();
        this.items.forEach(item => {
            if (item.age < 0) return;
            const cs = item.grid.cellSize, t = item.age / item.life;
            const x = item.grid.x + item.x * cs, y = item.grid.y + item.y * cs;
            if (item.kind === "particle") this.drawParticle(ctx, item, x, y, cs, t);
            else if (item.kind === "ring") this.drawRing(ctx, item, x, y, cs, t);
            else if (item.kind === "bolt") this.drawBolt(ctx, item, x, y, cs, t);
            else this.drawText(ctx, item, x, y, cs, t);
        });
        ctx.restore();
    }

    /** Petit carré (style pixel) qui rétrécit */
    drawParticle(ctx, p, x, y, cs, t) {
        const s = p.age / 1000;
        const size = Math.max(2, p.size * p.scale * cs * (1 - t * 0.6));
        ctx.globalAlpha = 1 - t * t;
        ctx.fillStyle = p.color;
        ctx.fillRect(x + p.vx * s * cs - size / 2, y + (p.vy * s + p.gravity * s * s / 2) * cs - size / 2, size, size);
    }

    /** Onde aplatie, posée sur la case */
    drawRing(ctx, { color, radius, scale }, x, y, cs, t) {
        const r = radius * scale * cs * (0.25 + 0.75 * (1 - (1 - t) ** 3));
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, cs * 0.07 * scale * (1 - t));
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    /** Coup renvoyé : une comète (tête crème, traîne bleue effilée) qui file vers l'attaquant */
    drawBolt(ctx, { to, scale }, x, y, cs, t) {
        const dx = to.grid.x + to.x * to.grid.cellSize - x, dy = to.grid.y + to.y * to.grid.cellSize - y;
        const length = Math.hypot(dx, dy) || 1;
        const head = Math.min(1, t * 1.25) * length, tail = Math.max(0, head - cs * 1.3);
        const r = cs * 0.13 * scale;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(tail, 0);
        ctx.lineTo(head, -r);
        ctx.arc(head, 0, r, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.lineWidth = Math.max(4, cs * 0.07);
        ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
        ctx.stroke();
        ctx.fillStyle = ThemeColors.GUARD;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(head, 0, r * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = ThemeColors.SURFACE;
        ctx.fill();
        ctx.restore();
    }

    /** Chiffre : surgit, monte, puis s'efface */
    drawText(ctx, { label, color, scale }, x, y, cs, t) {
        const pop = t < 0.18 ? 0.5 + t / 0.18 * 0.8 : Math.max(1, 1.3 - (t - 0.18) * 2.5);
        const size = Math.max(18, cs * 0.34) * scale * pop;
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        ctx.font = `700 ${size}px 'Fredoka', 'Pixelify Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.min(7, size * 0.25);
        ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
        ctx.fillStyle = color;
        const top = Math.max(y - cs * 0.45 * (1 - (1 - t) ** 2), this.topLimit + size * 0.7);
        ctx.strokeText(label, x, top);
        ctx.fillText(label, x, top);
    }
}

export const effects = new Effects();
