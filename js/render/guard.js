// --- BOUCLIER DE LA PARADE ---
// Un bouclier cerclé de bois, devant le personnage. C'est une information de jeu : il s'affiche même avec les effets
// visuels coupés (seuls ses mouvements s'arrêtent).
//   choisi  : il flotte sur la case où le joueur va parer
//   en garde : il surgit, puis se range. Coup paré : il recule et blanchit. Ultime : il se casse en deux.

import { ThemeColors } from '../core/config.js';
import { isMotionReduced } from '../core/effectSettings.js';
import { isWorn } from '../gameplay/accuracy.js';

const DURATION = 750;   // Durée d'affichage après le début de la parade (ms)

// Dessinés dans un carré de côté 1, centré sur (0, 0)
const SHIELD = new Path2D("M0-.5C.14-.41.28-.37.42-.37.45.02.31.32 0 .5-.31.32-.45.02-.42-.37-.28-.37-.14-.41 0-.5Z");
const HALF = new Path2D("M0-.5C.14-.41.28-.37.42-.37.45.02.31.32 0 .5Z");
const SPROUT = new Path2D("M-.03.24V0C-.2.02-.27-.08-.27-.2-.12-.21-.02-.14 0-.03.02-.14.12-.21.27-.2.27-.08.2.02.03 0V.24Z");
/** Ligne de cassure, de haut en bas */
const CRACK = [[0.06, -0.7], [-0.07, -0.22], [0.09, 0.02], [-0.06, 0.22], [0.03, 0.7]];

/**
 * Dessine le bouclier
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique, déjà centré sur le bouclier
 * @param {number} size : Hauteur
 * @param {number} [flash=0] : Blancheur, de 0 à 1
 */
function drawShield(ctx, size, flash = 0) {
    ctx.save();
    ctx.scale(size, size);
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.13;
    ctx.strokeStyle = ThemeColors.DAMAGE_OUTLINE;
    ctx.stroke(SHIELD);
    ctx.fillStyle = ThemeColors.WOOD_LIGHT;   // Cerclage
    ctx.fill(SHIELD);
    ctx.save();
    ctx.scale(0.76, 0.76);
    ctx.fillStyle = ThemeColors.GUARD;
    ctx.fill(SHIELD);
    ctx.fillStyle = ThemeColors.GUARD_DARK;   // Côté à l'ombre
    ctx.fill(HALF);
    ctx.fillStyle = ThemeColors.SURFACE;
    ctx.fill(SPROUT);
    ctx.restore();
    if (flash > 0) {
        ctx.globalAlpha *= flash;
        ctx.fillStyle = "#FFFFFF";
        ctx.fill(SHIELD);
    }
    ctx.restore();
}

/** Bouclier cassé : ses deux moitiés s'écartent et tombent */
function drawBroken(ctx, size, t) {
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * size * 0.6 * t, size * (t * t * 0.7 - t * 0.3));
        ctx.rotate(side * t * 0.9);
        ctx.beginPath();
        CRACK.forEach(([x, y]) => ctx.lineTo(x * size, y * size));
        ctx.lineTo(side * size, size * 0.7);
        ctx.lineTo(side * size, -size * 0.7);
        ctx.clip();
        drawShield(ctx, size);
        ctx.restore();
    }
}

/** Parade choisie mais pas encore jouée : le bouclier flotte devant le joueur, ou sur la case visée */
function drawPreview(ctx, player, feet, cs, now) {
    const { grid } = player;
    const aimed = grid.aim?.pointed;
    const away = aimed && aimed.occupant !== player;
    if (away ? !aimed.isReachable : isWorn(player, 1)) return;   // Case usée : il doit bouger pour parer
    const at = away ? grid.getCellCenter(aimed.col, aimed.row, aimed.height) : feet;
    const float = isMotionReduced() ? 0.5 : 0.5 + Math.sin(now / 260) * 0.5;
    ctx.save();
    if (away) {
        ctx.beginPath();
        ctx.ellipse(at.x, at.y + cs * 0.17, cs * (0.17 - float * 0.03), cs * 0.05, 0, 0, Math.PI * 2);
        ctx.fillStyle = ThemeColors.SHADOW;
        ctx.fill();
    }
    ctx.globalAlpha = 0.9;
    ctx.translate(at.x, at.y + cs * ((away ? -0.05 : 0.05) - float * 0.03));
    drawShield(ctx, cs * (away ? 0.42 : 0.31));
    ctx.restore();
}

/**
 * Dessine le bouclier d'un joueur, s'il pare ou s'apprête à parer
 * @param {CanvasRenderingContext2D} ctx : Contexte graphique
 * @param {Player} player : Joueur
 * @param {{x: number, y: number}} feet : Position de ses pieds
 * @param {number} cs : Largeur d'une case
 * @param {number} now : Date actuelle (ms)
 */
export function drawGuard(ctx, player, feet, cs, now) {
    const t = (now - player.guardAt) / DURATION;
    if (t >= 1) {
        if (player.guardPreview) drawPreview(ctx, player, feet, cs, now);
        return;
    }
    const size = cs * 0.33;
    const moving = !isMotionReduced();
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 4);
    ctx.translate(feet.x, feet.y + cs * 0.04);   // Sous les yeux : le visage reste visible
    if (player.guardResult === "broken") {
        if (moving) drawBroken(ctx, size, t);
        else drawBroken(ctx, size, 0.25);
    } else {
        const success = player.guardResult === "success";
        if (moving) {
            // Surgit en dépassant un peu sa taille, puis encaisse le coup en s'écrasant
            const pop = t < 0.1 ? t / 0.1 * 1.2 : Math.max(1, 1.2 - (t - 0.1) * 2);
            const hit = success ? Math.max(0, 1 - t / 0.4) * Math.sin(t * 42) * 0.12 : 0;
            const close = t > 0.8 ? 1 - (t - 0.8) * 2 : 1;
            ctx.scale(pop * close * (1 + hit), pop * close * (1 - hit));
        }
        drawShield(ctx, size, success ? Math.max(0, 0.85 - t * 2.6) : 0);
    }
    ctx.restore();
}
