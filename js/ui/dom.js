// --- ÉLÉMENTS DU DOM (index.html) ---
// Récupérés une seule fois au chargement et partagés par toute l'interface.

/**
 * Éléments d'un panneau de stats
 * @param {string} id : Identifiant du panneau ("stats-p1" ou "stats-p2")
 * @return {{root: HTMLElement, hearts: HTMLElement, heartIcons: Element[], extra: HTMLElement, energy: HTMLElement, energyValue: HTMLElement, parries: HTMLElement, parryIcons: HTMLElement}}
 */
function statsPanel(id) {
    const root = document.getElementById(id);
    return {
        root,
        hearts: root.querySelector(".stat-hearts"),
        heartIcons: [...root.querySelectorAll(".icon-heart")],
        extra: root.querySelector(".stat-extra"),
        energy: root.querySelector(".stat-energy"),
        energyValue: root.querySelector(".stat-energy-value"),
        parries: root.querySelector(".stat-parries"),
        parryIcons: root.querySelector(".parry-icons")
    };
}

/**
 * Pixels réels par pixel CSS d'un canvas : densité de l'écran et agrandissement du menu (propriété CSS zoom)
 * @param {HTMLCanvasElement} canvas : Canvas
 * @return {number} Résolution à utiliser pour un dessin net
 */
export const getCanvasDensity = canvas => Math.min(window.devicePixelRatio || 1, 2) * (canvas.currentCSSZoom || 1);

/** Panneaux de stats (cœurs + énergie) de chaque joueur */
export const STATS = { p1: statsPanel("stats-p1"), p2: statsPanel("stats-p2") };
const actionButtons = [...document.querySelectorAll("#ui-container .btn-action")];

/** Tous les éléments utilisés par les menus et l'écran de combat */
export const DOM = {
    // Écran titre
    mainMenu: document.getElementById("main-menu"),
    menuBase: document.getElementById("menu-base"),

    // Menu des paramètres
    btnOptions: document.getElementById("btn-options"),
    menuOptions: document.getElementById("menu-options"),
    keyList: document.getElementById("key-list"),
    btnResetKeys: document.getElementById("btn-reset-keys"),
    effectRows: [...document.querySelectorAll("[data-effect]")],
    effectsPreview: document.getElementById("effects-preview"),
    btnResetEffects: document.getElementById("btn-reset-effects"),
    btnFullscreen: document.getElementById("btn-fullscreen"),
    btnBackOptions: document.getElementById("btn-back-options"),

    // Menu multijoueur
    menuMultiplayer: document.getElementById("menu-multiplayer"),
    btnMultiplayer: document.getElementById("btn-multiplayer"),
    btnJoin: document.getElementById("btn-join"),
    btnPersoMenu: document.getElementById("btn-perso-menu"),
    btnBackMultiplayer: document.getElementById("btn-back-multiplayer"),
    codeDisplay: document.getElementById("room-code-display"),
    inputJoin: document.getElementById("input-join-code"),
    
    // Règles de l'hôte (invité)
    menuHostRules: document.getElementById("menu-host-rules"),
    hostRulesList: document.getElementById("host-rules-list"),
    btnHostRulesReady: document.getElementById("btn-host-rules-ready"),
    btnHostRulesLeave: document.getElementById("btn-host-rules-leave"),
    countdown: document.getElementById("countdown"),
    countdownText: document.getElementById("countdown-text"),
    countdownValue: document.getElementById("countdown-value"),

    // Menu de personnalisation
    menuPersonalization: document.getElementById("menu-personalization"),
    btnBackPersoPortrait: document.getElementById("btn-back-perso-portrait"),
    btnBackPersoLandscape: document.getElementById("btn-back-perso-landscape"),
    btnSavePerso: document.getElementById("btn-save-perso"),
    persoGridPreview: document.getElementById("perso-grid-preview"),
    avatarPreview: document.getElementById("avatar-preview"),
    appearanceOptions: document.getElementById("appearance-options"),
    attackTypesContainer: document.getElementById("attack-types-container"),
    attackDescription: document.getElementById("attack-description"),
    attackTestStatus: document.getElementById("attack-test-status"),
    
    // Menu de création de partie
    menuSettings: document.getElementById("menu-settings"),
    rulesContainer: document.getElementById("rules-container"),
    btnPreset1: document.getElementById("btn-preset-1"),
    btnPreset2: document.getElementById("btn-preset-2"),
    btnPreset3: document.getElementById("btn-preset-3"),
    btnCustomRules: document.getElementById("btn-custom-rules"),
    customRulesContainer: document.getElementById("custom-rules-container"),
    mapOptions: document.getElementById("map-options"),
    btnAI: document.getElementById("btn-ai"),

    // Menu des paramètres de partie
    btnHostMenu: document.getElementById("btn-host-menu"),
    btnHostStart: document.getElementById("btn-host-start"),
    btnBackMenu: document.getElementById("btn-back-menu"),
    settingHp: document.getElementById("setting-hp"),
    settingAtk: document.getElementById("setting-atk"),
    settingSpe: document.getElementById("setting-spe"),
    settingUlt: document.getElementById("setting-ult"),
    settingParries: document.getElementById("setting-parries"),
    parriesNote: document.getElementById("parries-note"),

    // Ecran de fin
    endScreen: document.getElementById("end-screen"),
    endMessage: document.getElementById("end-message"),
    lessonEnd: document.getElementById("lesson-end"),
    btnNextLesson: document.getElementById("btn-next-lesson"),
    btnPractice: document.getElementById("btn-practice"),
    btnRestart: document.getElementById("btn-restart"),
    btnMenuPrincipal: document.getElementById("btn-menu-principal"),
    rematchWaitingMessage: document.getElementById("rematch-waiting-message"),

    // Écran de combat
    boutons: actionButtons,
    rechargeHint: document.getElementById("recharge-hint"),
    parryHint: document.getElementById("parry-hint"),
    parryBadge: document.getElementById("parry-badge"),
    btnMove: actionButtons.find(btn => btn.dataset.action === "mouvement"),
    energyP1Container: STATS.p1.energy,
    energyP2Container: STATS.p2.energy,
    parriesP1: STATS.p1.parries,
    heartsP1Container: STATS.p1.hearts,
    heartsP2Container: STATS.p2.hearts,

    // Menu de langues
    langMenu: document.getElementById("lang-menu"),
    langOptions: document.querySelectorAll(".lang-option"),
    btnLang: document.getElementById("btn-lang"),

    // Écran de mise à jour
    updateScreen: document.getElementById("update-screen"),
    updateVersion: document.getElementById("update-version"),

    // Écran de tutoriel
    btnTutorial: document.getElementById("btn-tutorial"),
    tutorialBox: document.getElementById("tutorial-box"),
    tutorialMessage: document.getElementById("tutorial-message"),
    tutorialNext: document.getElementById("tutorial-next"),
    tutorialSteps: document.getElementById("tutorial-steps"),
    btnTutorialQuit: document.getElementById("btn-tutorial-quit"),

    // Menu des tutoriels
    menuTutorial: document.getElementById("menu-tutorial"),
    lessonList: document.getElementById("lesson-list"),
    btnBackTut: document.getElementById("btn-back-tut"),

    // Menu BPM
    bpmCheckbox: document.getElementById("setting-bpm-mode"),
    bpmSettings: document.getElementById("bpm-advanced-settings"),
    bpmQueueSize: document.getElementById("setting-bpm-queue"),
    bpmQueueDetailed: document.getElementById("setting-queue-detailed"),
    bpmQueueDetailedContainer: document.getElementById("setting-queue-detailed-container"),
    
    bpmTempo: document.getElementById("setting-bpm-tempo"),
    moveRangeCheckbox: document.getElementById("setting-move-range"),
    fallDamageCheckbox: document.getElementById("setting-fall-damage"),

    // Règles de hauteur
    reliefRules: document.getElementById("relief-rules"),
    heightCheckbox: document.getElementById("setting-height"),
    heightSettings: document.getElementById("height-settings"),
    oddsRows: [...document.querySelectorAll(".odds-row")].map(row => ({
        full: row.querySelector(".odds-full"),
        half: row.querySelector(".odds-half")
    }))
};
