import * as UI from '../ui/ui.js';
import { DOM } from '../ui/dom.js';
import { SpecialRules } from '../gameplay/rules.js';
import { getActionForKey, readKey } from '../core/keybinds.js';
import { getActionCost } from '../gameplay/combat.js';
import { isWorn } from '../gameplay/accuracy.js';
import { GameConfig } from '../core/config.js';
import { countParrySwipe } from '../core/parryHint.js';
import { vibrate } from '../core/effectSettings.js';
import { buildAttack, getAttackCells } from '../data/attacks.js';

/** Actions jouables sans choisir de case : un second appui sur le bouton les valide (la parade se fait alors sur place) */
const CELL_FREE = ["recharge", "parade"];
/** Actions qui visent sa propre île */
const ON_MY_GRID = ["mouvement", "parade"];
const SWIPE = 22;   // Glissement vertical (px) sur Déplacement qui passe en parade, ou en revient

/**
 * Configure les écouteurs d'événements pour les boutons d'action et les clics sur le terrain
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupControls(engine) {
    const uiContainer = document.getElementById("ui-container");
    let introPress = false;   // L'appui en cours a déjà fait avancer l'introduction du tutoriel
    let swipe = null;         // Glissement commencé sur le bouton Déplacement : { id, y, used }
    let press = null;         // Doigt qui vise une case : { id, action, onGrid, event (dernière position) }

    // Le navigateur n'autorise (ou ne réactive) le son qu'après un geste du joueur
    window.addEventListener("click", (e) => {
        engine.audio.init();
        playMenuSound(engine.audio, e.target);
    });
    
    if (uiContainer) {
        uiContainer.addEventListener("click", (e) => {
            const btn = e.target.closest(".btn-action");
            if (!btn) return;

            // Introduction du tutoriel : l'appui (pointerdown) l'a déjà fait avancer, sauf au clavier (detail = 0)
            if (e.detail && introPress) return;
            if (e.detail && swipe?.used) return;   // Le glissement a déjà servi
            // Parade choisie : son bouton devient « Valider ». À la souris, sa pastille la choisit directement
            const parry = btn === DOM.btnMove && (engine.actionActuelle === "parade" || (e.pointerType === "mouse" && e.target.closest(".parry-badge")));
            useAction(engine, parry ? "parade" : btn.dataset.action);
        });
    }

    // Glisser vers le haut sur Déplacement : parade (et vers le bas pour revenir au déplacement)
    DOM.btnMove.addEventListener("pointerdown", event => {
        swipe = event.button > 0 ? null : { id: event.pointerId, y: event.clientY, used: false };
    });
    const endSwipe = event => {
        if (event.pointerId === swipe?.id) DOM.btnMove.style.removeProperty("--pull");
    };
    window.addEventListener("pointermove", event => {
        if (event.pointerId !== swipe?.id || swipe.used || !event.buttons) return;
        const up = swipe.y - event.clientY;
        const possible = canParry(engine);
        DOM.btnMove.style.setProperty("--pull", possible ? Math.max(0, Math.min(1, up / SWIPE)) : 0);
        if (up >= SWIPE && possible) {
            countParrySwipe();
            useAction(engine, "parade");
        } else if (up <= -SWIPE && engine.actionActuelle === "parade" && engine.tutorial.canUse("mouvement")) useAction(engine, "mouvement");
        else return;
        swipe.used = true;
        vibrate([15]);
    });
    window.addEventListener("pointerup", endSwipe);
    window.addEventListener("pointercancel", endSwipe);

    // Clavier : chaque touche équivaut à un clic sur son bouton (js/core/keybinds.js)
    window.addEventListener("keydown", (event) => {
        if (event.repeat || event.metaKey || engine.gameState !== "playing") return;
        // Message du tutoriel : Espace ou Entrée passe aussi à la suite
        if (engine.tutorial.inIntro && (event.key === " " || event.key === "Enter")) {
            event.preventDefault();
            engine.advanceTutorial();
            return;
        }
        const action = getActionForKey(readKey(event));
        if (!action) return;
        event.preventDefault();
        engine.audio.init();
        // Sans focus restant sur un bouton cliqué, Espace ou Entrée ne le redéclenche pas
        document.activeElement?.blur();
        useAction(engine, action);
    });

    // Clic sur l'écran
    window.addEventListener("pointerdown", (event) => {
        if (event.target.closest?.("#btn-tutorial-quit")) return;
        introPress = engine.tutorial.inIntro;
        if (introPress) {
            engine.advanceTutorial();
            return;
        }
        if (event.button > 0) return;   // Clic droit ou molette

        if (engine.gameState !== "playing" || engine.isResolving || !engine.actionActuelle) return;
        if (event.target.closest?.('#ui-container')) return;

        // Recharge : pas de case à choisir, l'écran entier la valide
        if (engine.actionActuelle === "recharge") {
            engine.submitAction({ type: "recharge" });
            return;
        }
        if (event.pointerType === "mouse") {
            submitCell(engine, getPointedCell(engine, event));
            return;
        }
        // Au doigt : appuyer montre la visée, c'est relâcher qui valide
        press = { id: event.pointerId, action: engine.actionActuelle, onGrid: !!getPointedCell(engine, event), event };
        aimAtPointer(engine, event);
    });

    window.addEventListener("pointerup", (event) => {
        if (event.pointerId !== press?.id) return;
        const { action, onGrid } = press;
        press = null;
        // L'action a pu partir (BOOM) ou changer pendant l'appui
        if (engine.gameState !== "playing" || engine.isResolving || engine.actionActuelle !== action) return;
        const cell = getPointedCell(engine, event);
        // Doigt glissé hors de la grille : rien n'est joué, l'action reste choisie
        if (!cell && onGrid) aimAtPointer(engine, event);
        else submitCell(engine, cell);
    });

    // Geste repris par le système (notification, appel...) : l'appui est abandonné
    window.addEventListener("pointercancel", (event) => {
        if (event.pointerId !== press?.id) return;
        press = null;
        const { myGrid, oppGrid } = sides(engine);
        myGrid.aimAt([]);
        oppGrid.aimAt([]);
    });

    // Appui long : pas de menu du navigateur pendant la visée
    window.addEventListener("contextmenu", (event) => {
        if (press) event.preventDefault();
    });

    // Visée : la zone de l'attaque suit le pointeur (survol à la souris, glisser au doigt)
    window.addEventListener("pointermove", (event) => {
        if (engine.gameState !== "playing" || !engine.actionActuelle) return;
        if (event.pointerType !== "mouse" && (event.pointerId !== press?.id || press.action !== engine.actionActuelle)) return;
        if (press) press.event = event;
        aimAtPointer(engine, event);
    });

    // Mode BPM : au BOOM, une case encore visée au doigt est jouée, comme si le joueur venait de relâcher
    engine.playHeldAction = () => {
        if (!press || engine.isResolving || engine.actionActuelle !== press.action) return;
        const choice = getCellAction(engine, getPointedCell(engine, press.event));
        if (!choice) return;
        press = null;
        engine.submitAction(choice);
    };
}

/**
 * Case sous le pointeur, sur la grille concernée par l'action choisie (la sienne pour bouger, celle de l'adversaire pour attaquer)
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {PointerEvent} event : Événement
 * @return {Tile|null} Case, ou null hors de la grille ou au-dessus des boutons
 */
function getPointedCell(engine, event) {
    // Au doigt, event.target reste l'élément touché au départ : on cherche celui qui est dessous maintenant
    if (document.elementFromPoint(event.clientX, event.clientY)?.closest("#ui-container")) return null;
    const { myGrid, oppGrid } = sides(engine);
    // Coordonnées du monde (la caméra du tutoriel peut zoomer)
    const p = engine.renderer.camera.toWorld(event.clientX, event.clientY);
    return (ON_MY_GRID.includes(engine.actionActuelle) ? myGrid : oppGrid).getClickedCell(p.x, p.y);
}

/**
 * Action choisie, appliquée à une case
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {Tile|null} cell : Case choisie
 * @return {Object|null} Action, ou null si elle est impossible sur cette case
 */
function getCellAction(engine, cell) {
    const { me } = sides(engine);
    const action = engine.actionActuelle;
    if (!cell) return null;
    if (action === "parade" && cell.occupant === me) return isWorn(me, 1) ? null : { type: "parade" };
    if (ON_MY_GRID.includes(action)) {
        return SpecialRules.canMove(me, cell.col, cell.row) ? { type: action, col: cell.col, row: cell.row } : null;
    }
    if (!action.startsWith("attaque") || me.energy < getActionCost(action)) return null;
    return buildAttack(action, me.specialAttacks, cell.col, cell.row);
}

/**
 * Joue l'action choisie sur une case, si elle est possible
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {Tile|null} cell : Case choisie
 */
function submitCell(engine, cell) {
    const choice = getCellAction(engine, cell);
    if (choice) engine.submitAction(choice);
    else engine.tutorial.miss();
}

/**
 * Montre la zone visée sous le pointeur (déplacement ou attaque), ou l'efface hors de la grille
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {PointerEvent} event : Événement
 */
function aimAtPointer(engine, event) {
    const { myGrid, oppGrid, me } = sides(engine);
    const action = engine.actionActuelle;
    if (action === "recharge") return;
    const cell = getPointedCell(engine, event);
    if (ON_MY_GRID.includes(action)) {
        myGrid.aimAt(cell ? [{ col: cell.col, row: cell.row }] : [], { attacker: null, pointed: cell });
        return;
    }
    const attack = cell && buildAttack(action, me.specialAttacks, cell.col, cell.row);
    oppGrid.aimAt(getAttackCells(attack, oppGrid.cols, oppGrid.rows),
        cell && { attacker: me, pointed: cell, ultimate: action === "attaque_ultime" });
}

/**
 * Son des menus : une note qui monte pour avancer ou choisir, qui descend pour revenir en arrière.
 * Les boutons de combat restent muets : leur action a son propre son.
 * @param {AudioManager} audio : Sons du jeu
 * @param {Element} target : Élément cliqué
 */
function playMenuSound(audio, target) {
    const control = target.closest?.("button, .toggle");
    if (!control || control.classList.contains("btn-action")) return;
    const isBack = control.id.startsWith("btn-back") || ["btn-menu-principal", "btn-tutorial-quit"].includes(control.id);
    audio.play(isBack ? "back" : "select");
}

/**
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @return {boolean} Vrai si le joueur local peut choisir la parade maintenant
 */
const canParry = engine => engine.gameState === "playing" && !engine.tutorial.inIntro && engine.tutorial.canUse("parade")
    && GameConfig.PARRIES > 0 && sides(engine).me.parries > 0 && !DOM.btnMove.classList.contains("disabled");

/**
 * Choisit une action (clic, appui au doigt, glissement ou touche du clavier).
 * Demander une seconde fois la recharge ou la parade la valide (parade sur place).
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {string} action : Action ("parade" partage le bouton de "mouvement")
 */
function useAction(engine, action) {
    if (engine.tutorial.inIntro) {
        engine.advanceTutorial();
        return;
    }
    const parry = action === "parade";
    // Leçon sur la parade : Déplacement seul ne suffit pas, la consigne rappelle le geste
    if (action === "mouvement" && !engine.tutorial.canUse(action) && engine.tutorial.canUse("parade")) {
        engine.tutorial.miss();
        return;
    }
    const btn = parry ? DOM.btnMove : DOM.boutons.find(b => b.dataset.action === action);
    if (engine.gameState !== "playing" || btn.classList.contains("disabled") || !engine.tutorial.canUse(action)) return;
    if (parry && !canParry(engine)) return;

    if (CELL_FREE.includes(action) && engine.actionActuelle === action) {
        if (!engine.isResolving && !(parry && isWorn(sides(engine).me, 1))) engine.submitAction({ type: action });
        return;
    }

    engine.setAction(action);
    UI.resetActionButtons();
    btn.classList.add("actif");
}

/**
 * Grilles et joueur local selon le rôle
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @return {{myGrid: Grid, oppGrid: Grid, me: Player}}
 */
function sides(engine) {
    const p1 = engine.myRole !== "p2";
    return {
        myGrid: p1 ? engine.gridPlayer1 : engine.gridPlayer2,
        oppGrid: p1 ? engine.gridPlayer2 : engine.gridPlayer1,
        me: p1 ? engine.p1 : engine.p2
    };
}
