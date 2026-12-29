// --- LEÇONS DE TUTORIEL TERMINÉES (sauvegardées dans le navigateur) ---

const STORAGE_KEY = "bpm_tutorials";

/** @return {Set<string>} Identifiants des leçons terminées (js/data/lessons.js) */
export function getDoneLessons() {
    try {
        const ids = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return new Set(Array.isArray(ids) ? ids : []);
    } catch (e) {
        return new Set();
    }
}

/**
 * Marque une leçon comme terminée
 * @param {string} id : Identifiant de la leçon
 */
export function markLessonDone(id) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...getDoneLessons().add(id)]));
    } catch (e) {
        console.warn("Impossible de sauvegarder la progression du tutoriel.", e);
    }
}
