// --- SERVEURS ICE (STUN / TURN) ---
// STUN suffit quand les deux joueurs sont sur le même réseau ou derrière des box
// "permissives". Entre deux réseaux différents (4G, NAT strict, Wi-Fi public...)
// la connexion directe échoue : le serveur TURN (Metered) relaie alors les données.
// WebRTC privilégie toujours la liaison directe : le relais n'est utilisé qu'en dernier recours.
//
// La clé est publique (site statique) : le quota ci-dessous limite la consommation
// de chaque appareil, la limite globale se règle dans le tableau de bord Metered.
const TURN_CREDENTIALS_URL = "https://renniwkcalb.metered.live/api/v1/turn/credentials?apiKey=58f439ed22ab95e7b0c965e3ca40131b23da";

const STUN_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
];

// --- LIMITES DE CONSOMMATION DU RELAIS TURN ---
// Une partie normale échange quelques Ko : ces plafonds ne gênent jamais un vrai joueur
// mais empêchent un client modifié ou bogué de vider le quota mensuel Metered (20 Go).
const RELAY_MONTHLY_BUDGET = 50 * 1024 * 1024;   // par appareil et par mois
export const RELAY_SESSION_BUDGET = 5 * 1024 * 1024;    // par partie relayée
const TURN_FETCH_TIMEOUT_MS = 5000;              // au-delà, on se passe du relais
const RELAY_USAGE_KEY = 'bpm-relay-usage';

let iceServersPromise = null;

/**
 * Consommation TURN de l'appareil pour le mois en cours (localStorage)
 * @return {{month: string, bytes: number}}
 */
function readRelayUsage() {
    const month = new Date().toISOString().slice(0, 7);
    try {
        const saved = JSON.parse(localStorage.getItem(RELAY_USAGE_KEY));
        if (saved && saved.month === month) return saved;
    } catch (e) { /* stockage indisponible ou corrompu */ }
    return { month, bytes: 0 };
}

/**
 * Ajoute des octets relayés à la consommation du mois
 * @param {number} bytes : Octets échangés via TURN
 */
export function addRelayUsage(bytes) {
    if (bytes <= 0) return;
    const usage = readRelayUsage();
    usage.bytes += bytes;
    try { localStorage.setItem(RELAY_USAGE_KEY, JSON.stringify(usage)); } catch (e) { /* ignoré */ }
}

/**
 * Vrai si l'appareil a épuisé son quota mensuel de relais
 * @return {boolean}
 */
export function relayBudgetExceeded() {
    return readRelayUsage().bytes >= RELAY_MONTHLY_BUDGET;
}

/**
 * Récupère (une seule fois) la liste des serveurs ICE, TURN compris si le quota le permet
 * @return {Promise<Array>} Tableau iceServers pour RTCPeerConnection
 */
export function getIceServers() {
    if (!TURN_CREDENTIALS_URL || relayBudgetExceeded()) {
        if (TURN_CREDENTIALS_URL) console.warn("Quota relais TURN de l'appareil atteint ce mois-ci : STUN seul.");
        return Promise.resolve(STUN_SERVERS);
    }
    if (!iceServersPromise) {
        iceServersPromise = (async () => {
            try {
                const res = await fetch(TURN_CREDENTIALS_URL, { cache: 'no-store', signal: AbortSignal.timeout(TURN_FETCH_TIMEOUT_MS) });
                const turn = await res.json();
                if (Array.isArray(turn) && turn.length) return [...STUN_SERVERS, ...turn];
            } catch (e) {
                console.warn("Serveurs TURN indisponibles, STUN seul :", e);
            }
            iceServersPromise = null; // on retentera à la prochaine salle
            return STUN_SERVERS;
        })();
    }
    return iceServersPromise;
}
