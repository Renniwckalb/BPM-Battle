// --- MISE À JOUR AUTOMATIQUE ---
// Une nouvelle version (version.js) fait installer un nouveau service worker, qui télécharge le jeu en arrière-plan.
// Quand tout est prêt, un court écran de chargement s'affiche et la page se recharge toute seule.
// Jamais pendant une partie, ni quand le joueur crée ou rejoint une salle : on attend qu'il soit dans un menu sans risque.

import { DOM } from './dom.js';

const CHECK_INTERVAL = 10 * 60 * 1000;   // Recherche d'une nouvelle version, jeu ouvert (ms)
const SCREEN_TIME = 1200;                // Le temps de lire l'écran de mise à jour (ms)
const STORAGE_KEY = "bpm_updated_to";

/**
 * Version publiée sur le serveur
 * @return {Promise<string|null>} Version (null si le serveur ne répond pas)
 */
async function getOnlineVersion() {
    try {
        const response = await fetch("./version.js", { cache: "no-store" });
        return response.ok ? (await response.text()).match(/"(v[^"]+)"/)?.[1] ?? null : null;
    } catch (e) {
        return null;
    }
}

/**
 * Recharger maintenant ne fait-il rien perdre au joueur ?
 * @param {GameEngine} engine : Instance du moteur de jeu
 * @return {boolean} Vrai à l'accueil, dans la liste des tutoriels, ou au menu Multijoueur sans code saisi
 */
function canReload(engine) {
    if (engine.gameState !== "menu") return false;
    const toast = document.getElementById("toast");
    if (toast && !toast.hidden) return false;   // Message à lire (adversaire déconnecté...)
    return !DOM.menuBase.hidden || !DOM.menuTutorial.hidden || (!DOM.menuMultiplayer.hidden && !DOM.inputJoin.value);
}

/**
 * Évite de recharger en boucle si le serveur donne encore l'ancien jeu : un seul essai par version
 * @param {string} version : Version à installer
 * @return {boolean} Vrai si c'est le premier essai
 */
function isFirstTry(version) {
    try {
        if (sessionStorage.getItem(STORAGE_KEY) === version) return false;
        sessionStorage.setItem(STORAGE_KEY, version);
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * Enregistre le service worker et installe les nouvelles versions
 * @param {GameEngine} engine : Instance du moteur de jeu
 */
export async function setupUpdates(engine) {
    if (!("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    let installed = !!serviceWorker.controller;   // Faux à la toute première visite : rien à mettre à jour
    let waiting = false;

    // Un nouveau service worker a pris le relais : tous ses fichiers sont téléchargés
    serviceWorker.addEventListener("controllerchange", async () => {
        const isUpdate = installed;
        installed = true;
        if (!isUpdate || waiting) return;
        const version = await getOnlineVersion();
        // Même version : la page vient d'être ouverte et a déjà chargé le nouveau jeu
        if (waiting || !version || version === GAME_VERSION || !isFirstTry(version)) return;
        waiting = true;
        const timer = setInterval(() => {
            if (!canReload(engine)) return;
            clearInterval(timer);
            DOM.updateVersion.textContent = version;
            DOM.updateScreen.hidden = false;
            setTimeout(() => location.reload(), SCREEN_TIME);
        }, 500);
    });

    // Après le chargement du jeu, pour ne pas le ralentir
    if (document.readyState !== "complete") await new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
    try {
        // updateViaCache 'none' : le service worker et version.js sont toujours relus sur le serveur
        const registration = await serviceWorker.register("./service-worker.js", { updateViaCache: "none" });
        const check = () => registration.update().catch(() => { /* hors ligne : on réessaiera */ });
        setInterval(check, CHECK_INTERVAL);
        window.addEventListener("online", check);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    } catch (e) {
        console.warn("Service worker indisponible : pas de mise à jour automatique.", e);
    }
}
