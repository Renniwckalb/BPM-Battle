// --- HUD DE COMBAT : cœurs, énergie et barre d'actions ---
// updateHUD est appelé à chaque image : le DOM n'est modifié que si une valeur a changé.

import { getActionCost } from '../gameplay/combat.js';
import { GameConfig } from '../core/config.js';
import { isTouch } from '../core/inputDevice.js';
import { getHintOpacity } from '../core/rechargeHint.js';
import { getText } from './lang.js';
import { formatHearts } from '../core/hearts.js';
import { DOM, STATS } from './dom.js';

/** État affiché avant la première mise à jour : force un rafraîchissement complet */
const EMPTY_STATE = {
    role: undefined,
    p1Energy: -1,
    p2Energy: -1,
    p1Hp: -1,
    p2Hp: -1,
    p1Parries: -1,
    p2Parries: -1,
    p1Color: null,
    p2Color: null,
    isResolving: null,
    allowed: undefined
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
    panel.heartIcons.forEach((icon, index) => {
        icon.classList.toggle("lost", index >= hp);
        icon.firstElementChild.setAttribute("href", hp - index === 0.5 ? "#icon-heart-half" : "#icon-heart");
    });
    panel.extra.textContent = "+" + formatHearts(Math.max(0, hp - 3));
    panel.extra.hidden = hp <= 3;
}

/**
 * Met à jour les parades d'un joueur : un bouclier chacune, vide une fois utilisée (comme les cœurs)
 * @param {string} playerId : Identifiant du joueur ("p1" ou "p2")
 * @param {number} left : Parades restantes
 */
function updateParries(playerId, left) {
    const { parries, parryIcons } = STATS[playerId];
    parries.hidden = GameConfig.PARRIES === 0;
    parries.setAttribute("aria-label", `${getText("parry_left")} : ${left}`);
    parryIcons.innerHTML = Array.from({ length: GameConfig.PARRIES }, (_, i) =>
        `<svg class="icon icon-shield${i >= left ? " used" : ""}" aria-hidden="true"><use href="#icon-shield"></use></svg>`).join("");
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
 * @param {Set<string>|null} [allowed=null] : Seules actions utilisables (tutoriel), null = toutes
 */
export function updateHUD(myRole, p1, p2, isResolving, allowed = null) {
    // Mise à jour de l'énergie
    let energyChanged = false;
    
    if (lastState.p1Energy !== p1.energy) {
        if (lastState.p1Energy >= 0 && p1.energy > lastState.p1Energy) replayAnimation(STATS.p1.energy, "gain");
        STATS.p1.energyValue.textContent = String(p1.energy);
        lastState.p1Energy = p1.energy;
        energyChanged = true;
    }
    if (lastState.p2Energy !== p2.energy) {
        if (lastState.p2Energy >= 0 && p2.energy > lastState.p2Energy) replayAnimation(STATS.p2.energy, "gain");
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
    const now = Date.now();
    if (lastState.p1Hp !== p1.hp && now >= p1.hpHoldUntil) {
        if (p1.hp < lastState.p1Hp) replayAnimation(STATS.p1.root, "hit");
        updatePlayerHearts("p1", p1.hp);
        lastState.p1Hp = p1.hp;
    }
    if (lastState.p2Hp !== p2.hp && now >= p2.hpHoldUntil) {
        if (p2.hp < lastState.p2Hp) replayAnimation(STATS.p2.root, "hit");
        updatePlayerHearts("p2", p2.hp);
        lastState.p2Hp = p2.hp;
    }

    // Parades restantes, et pastille du bouton Déplacement
    for (const [id, player] of [["p1", p1], ["p2", p2]]) {
        const key = `${id}Parries`;
        if (lastState[key] === player.parries) continue;
        if (player.parries < lastState[key]) replayAnimation(STATS[id].parries, "spent");
        updateParries(id, player.parries);
        lastState[key] = player.parries;
        if (id === myRole) {
            DOM.parryBadge.hidden = GameConfig.PARRIES === 0;
            DOM.parryBadge.classList.toggle("empty", player.parries === 0);
        }
    }

    // Mise à jour des boutons
    let myEnergy = (myRole === "p2") ? p2.energy : p1.energy;
    
    if (isResolving) {
        if (lastState.isResolving !== true) {
            lockAllActions();
            lastState.isResolving = true;
        }
    } else {
        if (lastState.isResolving !== false || energyChanged || lastState.allowed !== allowed) {
            DOM.boutons.forEach(b => {
                const { action } = b.dataset;
                b.classList.toggle("disabled", myEnergy < getActionCost(action) || !!allowed && !allowed.has(action) && !(action === "mouvement" && allowed.has("parade")));
            });
            lastState.allowed = allowed;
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
 * Expose l'action en cours au CSS (body[data-action]) : curseur adapté, halo « touchez l'écran » pour la recharge.
 * La bulle du bouton Recharge dit quoi faire ensuite : appuyer encore, ou attendre le BOOM en mode BPM (elle part même sans valider).
 * Elle s'efface un peu à chaque recharge, puis disparaît pour de bon (js/core/rechargeHint.js).
 * @param {string|null} action : Action sélectionnée (null = aucune)
 * @param {Object} [options]
 * @param {boolean} [options.mustMove] : Parade impossible sur place (case haute usée)
 * @param {boolean} [options.swipeTip] : Déplacement choisi : rappelle, au doigt, qu'on peut le glisser pour parer
 */
export function setActionMode(action, { mustMove = false, swipeTip = false } = {}) {
    if (action === "recharge") {
        DOM.rechargeHint.textContent = getText(GameConfig.MODE_BPM ? "hint_recharge_bpm" : "hint_recharge");
        DOM.rechargeHint.style.opacity = getHintOpacity();
    }
    if (action === "parade") DOM.parryHint.textContent = getText(mustMove ? "hint_parry_move" : "hint_parry");
    swipeTip = swipeTip && isTouch();
    if (swipeTip) DOM.parryHint.textContent = getText("hint_parry_swipe");
    document.body.toggleAttribute("data-parry-tip", swipeTip);
    if (action) document.body.dataset.action = action;
    else delete document.body.dataset.action;
}

/**
 * Retire la surbrillance d'activation sur tous les boutons d'action.
 */
export function resetActionButtons() {
    DOM.boutons.forEach(b => b.classList.remove("actif"));
}
