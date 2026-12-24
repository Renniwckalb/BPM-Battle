// --- HUD DE COMBAT : cœurs, énergie et barre d'actions ---
// updateHUD est appelé à chaque image : le DOM n'est modifié que si une valeur a changé.

import { GameConfig } from '../core/config.js';
import { DOM, STATS } from './dom.js';

/** État affiché avant la première mise à jour : force un rafraîchissement complet */
const EMPTY_STATE = {
    role: undefined,
    p1Energy: -1,
    p2Energy: -1,
    p1Hp: -1,
    p2Hp: -1,
    p1Color: null,
    p2Color: null,
    isResolving: null
};
let lastState = { ...EMPTY_STATE };

/**
 * Réinitialise le cache d'état du HUD pour forcer son rafraîchissement
 */
export function resetHUDState() {
    lastState = { ...EMPTY_STATE };
}

/**
 * Met à jour l'affichage des cœurs de vie d'un joueur
 * @param {string} playerId : Identifiant du joueur ("p1" ou "p2")
 * @param {number} hp : Points de vie actuels
 */
function updatePlayerHearts(playerId, hp) {
    const panel = STATS[playerId];
    // Cœurs perdus : affichés vides (contour seul) pour que la perte reste lisible, même à 0 PV
    panel.heartIcons.forEach((icon, index) => icon.classList.toggle("lost", index >= hp));
    panel.extra.textContent = "+" + Math.max(0, hp - 3);
    panel.extra.hidden = hp <= 3;
}

/**
 * Relance une animation CSS de classe sur un élément
 * @param {HTMLElement} el : Élément
 * @param {string} cls : Classe portant l'animation
 */
function replayAnimation(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
}

/**
 * Met à jour les compteurs d'énergie, de vie et l'état des boutons d'action
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 * @param {Player} p1 : Instance du joueur 1
 * @param {Player} p2 : Instance du joueur 2
 * @param {boolean} isResolving : Indique si un tour est en cours de résolution
 */
export function updateHUD(myRole, p1, p2, isResolving) {
    // Mise à jour de l'énergie
    let energyChanged = false;
    
    if (lastState.p1Energy !== p1.energy) {
        STATS.p1.energyValue.textContent = String(p1.energy);
        lastState.p1Energy = p1.energy;
        energyChanged = true;
    }
    if (lastState.p2Energy !== p2.energy) {
        STATS.p2.energyValue.textContent = String(p2.energy);
        lastState.p2Energy = p2.energy;
        energyChanged = true;
    }

    // Affichage des containers selon le rôle
    if (lastState.role !== myRole) {
        DOM.energyP1Container.hidden = myRole === "p2";
        DOM.energyP2Container.hidden = myRole !== "p2";
        lastState.role = myRole;
    }

    // Bordure des panneaux de stats à la couleur de chaque joueur
    if (lastState.p1Color !== p1.color) {
        STATS.p1.root.style.setProperty("--player-color", p1.color);
        lastState.p1Color = p1.color;
    }
    if (lastState.p2Color !== p2.color) {
        STATS.p2.root.style.setProperty("--player-color", p2.color);
        lastState.p2Color = p2.color;
    }

    // Mise à jour des cœurs
    if (lastState.p1Hp !== p1.hp) {
        if (p1.hp < lastState.p1Hp) replayAnimation(STATS.p1.root, "hit");
        updatePlayerHearts("p1", p1.hp);
        lastState.p1Hp = p1.hp;
    }
    if (lastState.p2Hp !== p2.hp) {
        if (p2.hp < lastState.p2Hp) replayAnimation(STATS.p2.root, "hit");
        updatePlayerHearts("p2", p2.hp);
        lastState.p2Hp = p2.hp;
    }

    // Mise à jour des boutons
    let myEnergy = (myRole === "p2") ? p2.energy : p1.energy;
    
    if (isResolving) {
        if (lastState.isResolving !== true) {
            lockAllActions();
            lastState.isResolving = true;
        }
    } else {
        if (lastState.isResolving !== false || energyChanged) {
            DOM.btnMove.classList.remove("disabled");
            DOM.btnRecharge.classList.remove("disabled");
            
            if (myEnergy < GameConfig.COST_NORMAL_ATTACK) DOM.btnAttack.classList.add("disabled");
            else DOM.btnAttack.classList.remove("disabled");
            
            if (myEnergy < GameConfig.COST_SPECIAL_ATTACK) DOM.btnSpecial.classList.add("disabled");
            else DOM.btnSpecial.classList.remove("disabled");
            
            lastState.isResolving = false;
        }
    }
}

/**
 * Désactive tous les boutons d'action du HUD
 */
function lockAllActions() {
    DOM.boutons.forEach(b => b.classList.add("disabled"));
}

/**
 * Expose l'action en cours au CSS (body[data-action]) : curseur adapté, halo « touchez l'écran » pour la recharge
 * @param {string|null} action : Action sélectionnée (null = aucune)
 */
export function setActionMode(action) {
    if (action) document.body.dataset.action = action;
    else delete document.body.dataset.action;
}

/**
 * Retire la surbrillance d'activation sur tous les boutons d'action.
 */
export function resetActionButtons() {
    DOM.boutons.forEach(b => b.classList.remove("actif"));
}
