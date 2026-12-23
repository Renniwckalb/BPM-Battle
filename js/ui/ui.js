import { GameConfig } from '../core/config.js';
import { getText } from './lang.js';
// --- GESTION DE L'INTERFACE UTILISATEUR (HTML/CSS) ---
// Variable cache
let lastState = {
    role: undefined,
    p1Energy: -1,
    p2Energy: -1,
    p1Hp: -1,
    p2Hp: -1,
    p1Color: null,
    p2Color: null,
    isResolving: null
};

/**
 * Réinitialise le cache d'état du HUD pour forcer son rafraîchissement
 */
export function resetHUDState() {
    lastState = {
        role: undefined,
        p1Energy: -1,
        p2Energy: -1,
        p1Hp: -1,
        p2Hp: -1,
        p1Color: null,
        p2Color: null,
        isResolving: null
    };
}

// --- HUD DE COMBAT : panneaux de stats (cœurs + énergie) et barre d'actions (index.html) ---
/**
 * Éléments d'un panneau de stats
 * @param {string} id : Identifiant du panneau ("stats-p1" ou "stats-p2")
 * @return {{root: HTMLElement, hearts: HTMLElement, heartIcons: Element[], extra: HTMLElement, energy: HTMLElement, energyValue: HTMLElement}}
 */
function statsPanel(id) {
    const root = document.getElementById(id);
    return {
        root,
        hearts: root.querySelector(".stat-hearts"),
        heartIcons: [...root.querySelectorAll(".icon-heart")],
        extra: root.querySelector(".stat-extra"),
        energy: root.querySelector(".stat-energy"),
        energyValue: root.querySelector(".stat-energy-value")
    };
}
const STATS = { p1: statsPanel("stats-p1"), p2: statsPanel("stats-p2") };
const actionButtons = [...document.querySelectorAll("#ui-container .btn-action")];

// Récupération de tous les éléments du DOM
export const DOM = {
    // Écran titre
    mainMenu: document.getElementById("main-menu"),
    menuBase: document.getElementById("menu-base"),
    btnCampaign: document.getElementById("btn-campaign"),
    
    // Menu multijoueur
    menuMultiplayer: document.getElementById("menu-multiplayer"),
    btnMultiplayer: document.getElementById("btn-multiplayer"),
    btnHost: document.getElementById("btn-host"),
    btnJoin: document.getElementById("btn-join"),
    btnPersoMenu: document.getElementById("btn-perso-menu"),
    btnBackMultiplayer: document.getElementById("btn-back-multiplayer"),
    codeDisplay: document.getElementById("room-code-display"),
    inputJoin: document.getElementById("input-join-code"),
    
    // Menu de personnalisation
    menuPersonalization: document.getElementById("menu-personalization"),
    btnBackPersoPortrait: document.getElementById("btn-back-perso-portrait"),
    btnBackPersoLandscape: document.getElementById("btn-back-perso-landscape"),
    btnSavePerso: document.getElementById("btn-save-perso"),
    persoGridPreview: document.getElementById("perso-grid-preview"),
    avatarPreview: document.getElementById("avatar-preview"),
    appearanceOptions: document.getElementById("appearance-options"),
    attackTypesContainer: document.getElementById("attack-types-container"),
    
    // Menu de création de partie
    menuSettings: document.getElementById("menu-settings"),
    rulesContainer: document.getElementById("rules-container"),
    btnPreset1: document.getElementById("btn-preset-1"),
    btnPreset2: document.getElementById("btn-preset-2"),
    btnCustomRules: document.getElementById("btn-custom-rules"),
    customRulesContainer: document.getElementById("custom-rules-container"),
    btnAI: document.getElementById("btn-ai"),

    // Menu des paramètres de partie
    btnHostMenu: document.getElementById("btn-host-menu"),
    btnHostStart: document.getElementById("btn-host-start"),
    btnBackMenu: document.getElementById("btn-back-menu"),
    settingHp: document.getElementById("setting-hp"),
    settingAtk: document.getElementById("setting-atk"),
    settingSpe: document.getElementById("setting-spe"),

    // Ecran de fin
    endScreen: document.getElementById("end-screen"),
    endMessage: document.getElementById("end-message"),
    btnRestart: document.getElementById("btn-restart"),
    btnMenuPrincipal: document.getElementById("btn-menu-principal"),
    rematchWaitingMessage: document.getElementById("rematch-waiting-message"),
    endButtons: document.getElementById("end-buttons"),
    
    // Écran de combat
    uiContainer: document.getElementById("ui-container"),
    boutons: actionButtons,
    energyP1Container: STATS.p1.energy,
    energyP2Container: STATS.p2.energy,
    heartsP1Container: STATS.p1.hearts,
    heartsP2Container: STATS.p2.hearts,
    btnMove: actionButtons[0],
    btnRecharge: actionButtons[1],
    btnAttack: actionButtons[2],
    btnSpecial: actionButtons[3],

    // Menu de langues
    langMenu: document.getElementById("lang-menu"),
    langOptions: document.querySelectorAll(".lang-option"),
    btnLang: document.getElementById("btn-lang"),

    // Écran de tutoriel
    btnTutorial: document.getElementById("btn-tutorial"),
    tutorialBox: document.getElementById("tutorial-box"),
    tutorialMessage: document.getElementById("tutorial-message"),

    // Menu des tutoriels
    menuTutorial: document.getElementById("menu-tutorial"),
    btnTutBase: document.getElementById("btn-tut-base"),
    btnTutBpm: document.getElementById("btn-tut-bpm"),
    btnBackTut: document.getElementById("btn-back-tut"),

    // Menu BPM
    bpmCheckbox: document.getElementById("setting-bpm-mode"),
    bpmSettings: document.getElementById("bpm-advanced-settings"),
    bpmQueueSize: document.getElementById("setting-bpm-queue"),
    bpmQueueDetailed: document.getElementById("setting-queue-detailed"),
    bpmQueueDetailedContainer: document.getElementById("setting-queue-detailed-container"),
    
    bpmTempo: document.getElementById("setting-bpm-tempo"),
    moveRangeCheckbox: document.getElementById("setting-move-range")
};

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
export function lockAllActions() {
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

/**
 * Affiche l'écran de fin de partie avec le résultat (Victoire, Défaite, Égalité)
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 * @param {Player} p1 : Instance du joueur 1
 * @param {Player} p2 : Instance du joueur 2
 */
export function showGameOver(myRole, p1, p2) {
    DOM.endScreen.hidden = false;
    DOM.btnRestart.hidden = false; 
    DOM.rematchWaitingMessage.hidden = true;
    
    if(p1.hp <= 0 && p2.hp <= 0){
        DOM.endMessage.innerHTML = getText("draw");
    }
    else {
        if (myRole === "p1") {
            DOM.endMessage.innerText = (p1.hp > 0) ? getText("win") : getText("lose");
        } else {
            DOM.endMessage.innerText = (p2.hp > 0) ? getText("win") : getText("lose");
        }
    }
}

/**
 * Masque l'écran de jeu ou de fin et affiche le menu principal
 * @param {string} [targetMenu="base"] : Sous-menu à ouvrir ("base" ou "multiplayer")
 */
export function showMainMenu(targetMenu = "base") {
    DOM.endScreen.hidden = true;
    DOM.mainMenu.hidden = false;
    
    // Cacher
    DOM.menuBase.hidden = true;
    DOM.menuMultiplayer.hidden = true;
    DOM.menuSettings.hidden = true;
    DOM.menuTutorial.hidden = true;
    if (DOM.menuPersonalization) DOM.menuPersonalization.hidden = true;
    
    // Afficher
    if (targetMenu === "multiplayer") {
        DOM.menuMultiplayer.hidden = false;
    } else {
        DOM.menuBase.hidden = false;
    }
    
    DOM.codeDisplay.hidden = true;
    DOM.btnHostStart.hidden = false;
    DOM.btnAI.hidden = false;
    DOM.btnBackMenu.hidden = true;
    DOM.inputJoin.value = "";
    DOM.tutorialBox.hidden = true;
    updateTutorialStep(0, 0);
}

/**
 * Masque le menu principal et positionne les conteneurs de statistiques selon le rôle
 * @param {string} myRole : Rôle du joueur local ("p1" ou "p2")
 */
export function prepareStartGame(myRole) {
    DOM.mainMenu.hidden = true;
    const me = (myRole === "p2") ? STATS.p2.root : STATS.p1.root;
    const opponent = (myRole === "p2") ? STATS.p1.root : STATS.p2.root;
    me.className = "stats-container player-stats";
    opponent.className = "stats-container opponent-stats";
}

/**
 * Met à jour le texte du tutoriel et met en surbrillance les éléments d'interface correspondants
 * @param {number} stepNumber : Numéro de l'étape actuelle
 * @param {number} [p1Energy=0] : Énergie actuelle du joueur 1
 * @param {boolean} [isFail=false] : Indique si le joueur s'est trompé d'action
 */
export function updateTutorialStep(stepNumber, p1Energy = 0, isFail = false) {
    if ((stepNumber > 0 && stepNumber <= 15) || (stepNumber >= 20 && stepNumber <= 25)) {
        // Pas de message d'erreur pour cette étape : on réaffiche la consigne plutôt que la clé brute
        const failKey = `tut_fail_${stepNumber}`;
        const textKey = isFail && getText(failKey) !== failKey ? failKey : `tut_${stepNumber}`;
        DOM.tutorialMessage.innerText = getText(textKey);
    }

    const hearts = [DOM.heartsP1Container, DOM.heartsP2Container];
    const energies = [DOM.energyP1Container, DOM.energyP2Container];
    [...hearts, ...energies].forEach(el => el.classList.remove("highlight-ui"));
    DOM.boutons.forEach(btn => btn.classList.remove("btn-tutorial-highlight"));
    window.highlightBpmQueue = false;

    switch (stepNumber) {
        case 5:
            hearts.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 6:
            energies.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 7:
            DOM.boutons.forEach(btn => btn.classList.add("btn-tutorial-highlight"));
            break;
        case 9:
        case 22:
            DOM.btnMove.classList.add("btn-tutorial-highlight");
            break;
        case 10:
        case 12:
        case 23:
            DOM.btnRecharge.classList.add("btn-tutorial-highlight");
            break;
        case 11:
        case 13:
            energies.forEach(el => el.classList.add("highlight-ui"));
            DOM.btnAttack.classList.add("btn-tutorial-highlight");
            break;
        case 14:
            if (p1Energy < 3) DOM.btnRecharge.classList.add("btn-tutorial-highlight");
            else DOM.btnSpecial.classList.add("btn-tutorial-highlight");
            energies.forEach(el => el.classList.add("highlight-ui"));
            break;
        case 24:
            energies.forEach(el => el.classList.add("highlight-ui"));
            DOM.btnAttack.classList.add("btn-tutorial-highlight");
            window.highlightBpmQueue = true;
            break;
        case 25:
            window.highlightBpmQueue = true;
            break;
    }
}

/**
 * Affiche un message temporaire en haut de l'écran (ex. déconnexion de l'adversaire)
 * @param {string} text : Texte à afficher
 * @param {number} [duration=4000] : Durée d'affichage en millisecondes
 */
let toastTimer = null;
export function showToast(text, duration = 4000) {
    let toast = document.getElementById("toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.setAttribute("role", "alert");
        document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, duration);
}
