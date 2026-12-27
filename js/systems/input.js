import { GameConfig } from '../core/config.js';
import * as UI from '../ui/ui.js';
import { SpecialRules } from '../gameplay/rules.js';
import { getAttackCells } from '../data/attacks.js';

/**
 * Configure les écouteurs d'événements pour les boutons d'action et les clics sur le terrain
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export function setupControls(engine) {
    const uiContainer = document.getElementById("ui-container");
    let introPress = false;   // L'appui en cours a déjà fait avancer l'introduction du tutoriel

    // Le navigateur n'autorise (ou ne réactive) le son qu'après un geste du joueur
    window.addEventListener("click", () => engine.audio.init());
    
    if (uiContainer) {
        uiContainer.addEventListener("click", (e) => {
            const btn = e.target.closest(".btn-action");
            if (!btn) return;

            // Introduction du tutoriel : l'appui (pointerdown) l'a déjà fait avancer, sauf au clavier (detail = 0)
            if (e.detail && introPress) return;
            if (engine.tutorial.inIntro) {
                engine.advanceTutorial();
                return;
            }
            if (engine.gameState !== "playing") return;
            
            // Empêche de cliquer si le bouton est désactivé
            if (btn.classList.contains("disabled")) return; 
            
            const action = btn.getAttribute("data-action");
            engine.setAction(action);
            UI.resetActionButtons();
            btn.classList.add("actif");
        });
    }

    // Clic sur l'écran
    window.addEventListener("pointerdown", (event) => {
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
        if (engine.actionActuelle === "attaque_normale" && me.energy >= GameConfig.COST_NORMAL_ATTACK && clickedOpp) {
            myActionChoice = { type: "attaque_normale", col: clickedOpp.col, row: clickedOpp.row };
        }
        if (engine.actionActuelle === "attaque_special" && me.energy >= GameConfig.COST_SPECIAL_ATTACK && clickedOpp) {
            myActionChoice = { 
                type: "attaque_special", 
                id: me.specialAttack,
                col: clickedOpp.col, 
                row: clickedOpp.row 
            };
        }
        // Envoie de l'action si valide
        if (myActionChoice) {
            engine.submitAction(myActionChoice);
        }
    });

    // Visée : la zone de l'attaque suit le pointeur (survol à la souris, glisser au doigt)
    window.addEventListener("pointermove", (event) => {
        const action = engine.actionActuelle;
        if (engine.gameState !== "playing" || !action || !action.startsWith("attaque")) return;
        const { oppGrid, me } = sides(engine);
        const p = engine.renderer.camera.toWorld(event.clientX, event.clientY);
        const tile = oppGrid.getClickedCell(p.x, p.y);
        const attack = tile && { type: action, id: me.specialAttack, col: tile.col, row: tile.row };
        oppGrid.aimAt(getAttackCells(attack, oppGrid.cols, oppGrid.rows));
    });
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
