// --- MENU DE PERSONNALISATION ---
// Deux onglets (voir js/ui/tabs.js) :
//  - "character" : apparence du personnage (js/ui/appearanceEditor.js)
//  - "attack"    : choix des deux attaques spéciales, à tester (ainsi que l'ultime) sur un mannequin (js/ui/attackTester.js)
// Les attaques viennent du registre SpecialAttacks : en ajouter une la fait apparaître ici.

import { DOM } from './dom.js';
import { getText } from './lang.js';
import { setupTabs } from './tabs.js';
import { SpecialAttacks, normalizeAttacks } from '../data/attacks.js';
import { loadProfile, saveProfile } from '../core/profile.js';
import { createAppearanceEditor } from './appearanceEditor.js';
import { createAttackTester } from './attackTester.js';

/** Onglet de chaque attaque spéciale → position dans le profil (l'onglet Ultime n'a pas de choix à lui) */
const SLOTS = { attaque_special: 0, attaque_special2: 1 };

/**
 * Agrandissement du menu : il garde les mêmes proportions sur tous les écrans.
 * Taille 1 = écran de référence de chaque disposition (voir css/personalization.css et css/screens.css).
 * @return {number} Échelle
 */
function getMenuZoom() {
    const W = window.innerWidth, H = window.innerHeight;
    const [refW, refH] = W <= H || W < 640 ? [390, 700]   // Portrait
        : H <= 500 ? [844, 390]                           // Téléphone couché
        : [1000, 620];                                    // PC, tablette couchée
    return Math.min(W / refW, H / refH);
}

/**
 * Crée le sélecteur des deux attaques spéciales : onglets Spécial 1 / Spécial 2 / Ultime, choix et testeur
 * @return {{get: Function, set: Function, stop: Function, redraw: Function}} Contrôle du sélecteur
 */
function createAttackPicker() {
    let attacks = normalizeAttacks();
    let action = "attaque_special";
    const tester = createAttackTester(DOM.persoGridPreview, DOM.attackTestStatus);

    // Un bouton par attaque du registre
    DOM.attackTypesContainer.innerHTML = "";
    const buttons = Object.entries(SpecialAttacks).map(([id, attack]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-menu btn-green inactive";
        btn.dataset.attackId = id;
        btn.dataset.i18n = "btn_atk_" + id;
        btn.innerText = getText(btn.dataset.i18n) || attack.name;
        btn.addEventListener("click", () => choose(id));
        DOM.attackTypesContainer.appendChild(btn);
        return btn;
    });

    /**
     * Change l'attaque de l'onglet affiché. Si l'autre bouton l'utilise déjà, les deux sont échangées.
     * @param {string} id : Identifiant de l'attaque
     */
    function choose(id) {
        const slot = SLOTS[action];
        if (attacks[1 - slot] === id) attacks[1 - slot] = attacks[slot];
        attacks[slot] = id;
        refresh();
    }

    /** Met à jour les choix, la description et le testeur */
    function refresh() {
        const ultimate = action === "attaque_ultime";
        const selected = attacks[SLOTS[action]];
        DOM.attackTypesContainer.hidden = ultimate;
        // Attaque de l'autre bouton : autre couleur + étiquette, mais cliquable (échange, voir choose)
        const other = attacks[1 - SLOTS[action]];
        const otherLabel = getText(SLOTS[action] === 0 ? "action_special2" : "action_special");
        buttons.forEach(btn => {
            const taken = btn.dataset.attackId === other;
            btn.classList.toggle("taken", taken);
            if (taken) btn.dataset.slot = otherLabel;
            else delete btn.dataset.slot;
            btn.classList.toggle("inactive", !taken && btn.dataset.attackId !== selected);
            btn.setAttribute("aria-pressed", String(btn.dataset.attackId === selected));
        });
        // Texte de l'ultime : les deux Triple, Triple (fusion) avec une zone, autre fusion, ou deux attaques indépendantes
        const isZone = id => !SpecialAttacks[id].turns && !SpecialAttacks[id].damage;
        const ultimateText = attacks.every(id => SpecialAttacks[id].turns) ? "desc_ult_double"
            : attacks.includes("triple") && attacks.some(isZone) ? "desc_ult_spread"
            : attacks.some(id => SpecialAttacks[id].fusion) ? "desc_ult_fusion" : "desc_ult_both";
        DOM.attackDescription.innerText = ultimate
            ? `${attacks.map(id => getText("btn_atk_" + id)).join(" + ")}\n${getText(ultimateText)}`
            : getText("desc_" + selected);
        tester.show(action, attacks);
    }

    const tabs = setupTabs("atkslot", { onChange: name => { action = name; refresh(); } });

    return {
        get: () => [...attacks],
        set(ids) {
            attacks = normalizeAttacks(ids);
            tabs.select("attaque_special");
        },
        stop: tester.stop,
        redraw: tester.redraw
    };
}

/**
 * Initialise le menu de personnalisation
 * @param {Object} nav
 * @param {Function} nav.onClose : Appelée à la fermeture du menu (retour ou sauvegarde)
 * @return {{open: Function}} Contrôle du menu
 */
export function setupPersonalization({ onClose }) {
    const tabs = setupTabs("perso");
    const attackPicker = createAttackPicker();
    const appearanceEditor = createAppearanceEditor(DOM.appearanceOptions, DOM.avatarPreview);

    /** Adapte le menu à l'écran, et redessine ses images à la bonne résolution */
    function fitScreen() {
        if (DOM.menuPersonalization.hidden) return;
        DOM.menuPersonalization.style.setProperty("--menu-zoom", getMenuZoom().toFixed(3));
        appearanceEditor.refresh();
        attackPicker.redraw();
    }
    window.addEventListener("resize", fitScreen);

    const close = () => {
        attackPicker.stop();
        DOM.menuPersonalization.hidden = true;
        onClose();
    };

    DOM.btnBackPersoPortrait.addEventListener("click", close);
    DOM.btnBackPersoLandscape.addEventListener("click", close);
    DOM.btnSavePerso.addEventListener("click", () => {
        saveProfile({ attacks: attackPicker.get(), appearance: appearanceEditor.get() });
        close();
    });

    return {
        /** Ouvre le menu avec le profil sauvegardé, sur le premier onglet */
        open() {
            const profile = loadProfile();
            DOM.menuPersonalization.hidden = false;
            fitScreen();
            tabs.select("character");
            attackPicker.set(profile.attacks);
            appearanceEditor.set(profile.appearance);
        }
    };
}
