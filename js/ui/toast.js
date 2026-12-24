// --- MESSAGE TEMPORAIRE ---

let toastTimer = null;

/**
 * Affiche un message temporaire en haut de l'écran (ex. déconnexion de l'adversaire)
 * @param {string} text : Texte à afficher
 * @param {number} [duration=4000] : Durée d'affichage en millisecondes
 */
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
