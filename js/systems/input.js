import * as UI from '../ui/ui.js';
import { SpecialRules } from '../gameplay/rules.js';
import { getActionForKey, readKey } from '../core/keybinds.js';
import { getActionCost } from '../gameplay/combat.js';
import { buildAttack, getAttackCells } from '../data/attacks.js';

/**
 * Configure les écouteurs d'événements pour les boutons d'action et les clics sur le terrain
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupControls(engine) {
    const uiContainer = document.getElementById("ui-container");
    let introPress = false;   // L'appui en cours a déjà fait avancer l'introduction du tutoriel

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
            useActionButton(engine, btn);
        });
    }

    // Clavier : chaque touche équivaut à un clic sur son bouton (js/core/keybinds.js)
    window.addEventListener("keydown", (event) => {
        if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || engine.gameState !== "playing") return;
        // Message du tutoriel : Espace ou Entrée passe aussi à la suite
        if (engine.tutorial.inIntro && (event.key === " " || event.key === "Enter")) {
            event.preventDefault();
            engine.advanceTutorial();
            return;
        }
        const action = getActionForKey(readKey(event));
        const btn = action && UI.DOM.boutons.find(b => b.dataset.action === action);
        if (!btn) return;
        event.preventDefault();
        engine.audio.init();
        // Sans focus restant sur un bouton cliqué, Espace ou Entrée ne le redéclenche pas
        document.activeElement?.blur();
        useActionButton(engine, btn);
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

        const { myGrid, oppGrid, me } = sides(engine);
        let myActionChoice = null;
        // Coordonnées du monde (la caméra du tutoriel peut zoomer)
        const p = engine.renderer.camera.toWorld(event.clientX, event.clientY);
        let clickedMy = myGrid.getClickedCell(p.x, p.y);
        let clickedOpp = oppGrid.getClickedCell(p.x, p.y);

        // Validation de l'action
        if (engine.actionActuelle === "mouvement" && clickedMy) {
            if (SpecialRules.canMove(me, clickedMy.col, clickedMy.row)) {
                myActionChoice = { type: "mouvement", col: clickedMy.col, row: clickedMy.row };
            }
        }
        if (engine.actionActuelle === "recharge") {
            myActionChoice = { type: "recharge" };
        }
        if (engine.actionActuelle.startsWith("attaque") && clickedOpp && me.energy >= getActionCost(engine.actionActuelle)) {
            myActionChoice = buildAttack(engine.actionActuelle, me.specialAttacks, clickedOpp.col, clickedOpp.row);
        }
        // Envoie de l'action si valide
        if (myActionChoice) {
            engine.submitAction(myActionChoice);
        } else {
            engine.tutorial.miss();
        }
    });

    // Visée : la zone de l'attaque suit le pointeur (survol à la souris, glisser au doigt)
    window.addEventListener("pointermove", (event) => {
        const action = engine.actionActuelle;
        if (engine.gameState !== "playing" || !action) return;
        const { myGrid, oppGrid, me } = sides(engine);
        const p = engine.renderer.camera.toWorld(event.clientX, event.clientY);
        if (action === "mouvement") {
            const target = myGrid.getClickedCell(p.x, p.y);
            myGrid.aimAt(target ? [{ col: target.col, row: target.row, damage: 0 }] : []);
            return;
        }
        if (!action.startsWith("attaque")) return;
        const tile = oppGrid.getClickedCell(p.x, p.y);
        const attack = tile && buildAttack(action, me.specialAttacks, tile.col, tile.row);
        oppGrid.aimAt(getAttackCells(attack, oppGrid.cols, oppGrid.rows));
    });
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
 * Utilise un bouton d'action (clic, appui au doigt ou touche du clavier).
 * Recharge n'a pas de case à choisir : un second appui sur le bouton la valide.
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @param {HTMLElement} btn : Bouton
 */
function useActionButton(engine, btn) {
    if (engine.tutorial.inIntro) {
        engine.advanceTutorial();
        return;
    }
    if (engine.gameState !== "playing" || btn.classList.contains("disabled") || !engine.tutorial.canUse(btn.dataset.action)) return;

    if (btn.dataset.action === "recharge" && engine.actionActuelle === "recharge") {
        if (!engine.isResolving) engine.submitAction({ type: "recharge" });
        return;
    }

    engine.setAction(btn.dataset.action);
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
