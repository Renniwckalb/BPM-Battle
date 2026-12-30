// --- TESTEUR D'ATTAQUES (menu de personnalisation, onglet Attaque) ---
// Petite grille avec un mannequin immobile et invincible : toucher une case lance l'attaque choisie dessus.
// Les attaques sont jouées avec les mêmes fonctions que le combat (js/data/attacks.js), un tour toutes les TURN_MS.

import { getCanvasDensity } from './dom.js';
import { getText } from './lang.js';
import { buildAttack, getAttackCells, getAttackStrikes, resolveStrikes } from '../data/attacks.js';
import { drawCharacter, normalizeAppearance } from '../render/character/index.js';
import { onSpritesReady } from '../render/sprites.js';

/** Taille de la grille (le mannequin est au centre) */
const SIZE = 3;
const CENTER = Math.floor(SIZE / 2);
const TURN_MS = 800;
const HIT_MS = 300;
const DUMMY = normalizeAppearance({ shape: "block", face: "sleepy", cheeks: "none", feet: "round", accessory: "none", color: "#C49A6C" });

/**
 * Crée le testeur
 * @param {HTMLElement} container : Conteneur de la grille
 * @param {HTMLElement} status : Ligne de résultat (tour et dégâts infligés)
 * @return {{show: Function, stop: Function, redraw: Function}} Contrôle du testeur
 */
export function createAttackTester(container, status) {
    let action = "attaque_special";
    let specials = [];
    let aim = { col: CENTER, row: CENTER };
    let turnTimer = null, hitTimer = null;

    container.innerHTML = "";
    container.style.setProperty("--preview-size", SIZE);
    const cells = Array.from({ length: SIZE * SIZE }, (_, i) => {
        const col = i % SIZE, row = Math.floor(i / SIZE);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "grid-cell";
        cell.setAttribute("aria-label", `${col + 1}, ${row + 1}`);
        const aimHere = () => { aim = { col, row }; showAim(); };
        cell.addEventListener("pointerenter", aimHere);
        cell.addEventListener("focus", aimHere);
        cell.addEventListener("click", () => { aimHere(); launch(); });
        container.appendChild(cell);
        return cell;
    });

    // Mannequin
    const dummyCell = cells[CENTER * SIZE + CENTER];
    const canvas = document.createElement("canvas");
    canvas.className = "dummy";
    dummyCell.appendChild(canvas);

    /** Dessine le mannequin (corps blanc quand il est touché) */
    function drawDummy(hurt = false) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;   // Masqué : rien à dessiner
        const dpr = getCanvasDensity(canvas);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawCharacter(ctx, { x: w / 2, y: h * 0.86, size: w * 0.66, appearance: DUMMY, hurt, t: 1000 });
    }
    new ResizeObserver(() => drawDummy()).observe(canvas);
    onSpritesReady(() => drawDummy());

    /**
     * Applique une classe aux cases d'une liste et la retire aux autres
     */
    function mark(cls, targets) {
        const indexes = new Set(targets.map(t => t.row * SIZE + t.col));
        cells.forEach((cell, i) => cell.classList.toggle(cls, indexes.has(i)));
    }

    /** Montre la zone visée et ses dégâts */
    function showAim() {
        const targets = getAttackCells(buildAttack(action, specials, aim.col, aim.row), SIZE, SIZE);
        mark("aimed", targets);
        cells.forEach(cell => delete cell.dataset.damage);
        targets.forEach(t => { cells[t.row * SIZE + t.col].dataset.damage = t.damage; });
    }

    /** Lance l'attaque sur la case visée (un nouveau lancer remplace celui en cours) */
    function launch() {
        stop();
        let strikes = getAttackStrikes(buildAttack(action, specials, aim.col, aim.row), SIZE, SIZE);
        const turns = Math.max(...strikes.map(s => s.steps.length));
        let turn = 0, total = 0;

        const playTurn = () => {
            const { hits, next } = resolveStrikes(strikes);
            strikes = next;
            turn++;
            mark("hit", hits);
            mark("threat", resolveStrikes(next).hits);

            const onDummy = hits.find(t => t.col === CENTER && t.row === CENTER);
            if (onDummy) {
                total += onDummy.damage;
                drawDummy(true);
                popDamage(onDummy.damage);
            }
            status.textContent = `${getText("test_turn")} ${turn}/${turns} · ${getText("test_damage")} ${total}`;

            hitTimer = setTimeout(() => { mark("hit", []); drawDummy(); }, HIT_MS);
            turnTimer = next.length ? setTimeout(playTurn, TURN_MS) : null;
        };
        playTurn();
    }

    /** Affiche les dégâts qui s'envolent au-dessus du mannequin */
    function popDamage(damage) {
        const pop = document.createElement("span");
        pop.className = "damage-pop";
        pop.textContent = "−" + damage;
        pop.addEventListener("animationend", () => pop.remove());
        dummyCell.appendChild(pop);
    }

    /** Arrête l'attaque en cours */
    function stop() {
        clearTimeout(turnTimer);
        clearTimeout(hitTimer);
        mark("hit", []);
        mark("threat", []);
        dummyCell.querySelectorAll(".damage-pop").forEach(el => el.remove());
        drawDummy();
        status.textContent = "";
    }

    return {
        /**
         * Choisit l'attaque à tester et montre sa zone, lancée au centre
         * @param {string} newAction : Bouton testé ("attaque_special", "attaque_special2" ou "attaque_ultime")
         * @param {[string, string]} newSpecials : Attaques spéciales choisies
         */
        show(newAction, newSpecials) {
            stop();
            action = newAction;
            specials = newSpecials;
            aim = { col: CENTER, row: CENTER };
            showAim();
        },
        stop,
        redraw: () => drawDummy()
    };
}
