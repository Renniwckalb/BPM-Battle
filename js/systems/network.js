// --- GESTION DU RÉSEAU (PeerJS) ---
// Création des salles, connexion et envoi des messages.
// Voir relay.js (serveurs STUN/TURN, quotas) et connectionMonitor.js (déconnexions, flood).

import ConnectionMonitor from './connectionMonitor.js';
import { getIceServers, relayBudgetExceeded } from './relay.js';

let peer = null;
let conn = null;

// Délai max pour établir la liaison avec l'hôte (le relais TURN peut prendre quelques secondes)
const CONNECT_TIMEOUT_MS = 20000;

// Pause avant de se reconnecter au serveur PeerJS (hors ligne, une reconnexion immédiate échouerait en boucle)
const RECONNECT_DELAY_MS = 2000;

const MAX_MESSAGE_SIZE = 16 * 1024;              // taille max d'un message (octets JSON)

// Incrémenté à chaque nouvelle salle / fermeture : invalide les créations en cours
let session = 0;

// Callback global appelé quand la liaison avec l'adversaire est perdue
let connectionLostHandler = null;

/**
 * Enregistre le callback appelé quand l'adversaire se déconnecte (hors fermeture volontaire)
 * @param {Function} handler : reçoit la raison ('closed', 'timeout', 'relay-limit', 'flood')
 */
export function onConnectionLost(handler) {
    connectionLostHandler = handler;
}

/**
 * Crée un Peer avec les bons serveurs ICE, sauf si une autre action a eu lieu entre-temps
 * @param {string} [id] : ID PeerJS souhaité (hôte) ; absent pour un client
 * @return {Promise<Peer|null>}
 */
async function createPeer(id) {
    const mySession = ++session;
    const iceServers = await getIceServers();
    if (mySession !== session) return null;
    if (typeof Peer === "undefined") throw new Error("Librairie PeerJS non chargée");
    const options = { config: { iceServers } };
    const p = id ? new Peer(id, options) : new Peer(options);
    peer = p;
    keepAlive(p);
    return p;
}

/**
 * Garde le pair connecté au serveur de signalisation PeerJS.
 * Sans ça, si l'onglet passe en arrière-plan (mobile, changement d'appli pour
 * envoyer le code...), le serveur oublie l'ID et le client reçoit
 * "Could not connect to peer bpm-XXXX".
 */
function keepAlive(p) {
    p.on('disconnected', () => {
        setTimeout(() => {
            if (p === peer && p.disconnected && !p.destroyed) p.reconnect();
        }, RECONNECT_DELAY_MS);
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && peer && peer.disconnected && !peer.destroyed) {
        peer.reconnect();
    }
});

// Surveillance de la liaison ouverte (null tant qu'aucune partie n'est connectée)
let monitor = null;

/**
 * Surveille une liaison qui vient de s'ouvrir et prévient le jeu si elle est perdue
 * @param {Object} c : DataConnection ouverte
 * @param {Function} onData : Callback du jeu pour les messages utiles
 */
function startMonitor(c, onData) {
    stopMonitor();
    monitor = new ConnectionMonitor(c, {
        onData,
        onLost: (reason) => {
            console.warn("Liaison avec l'adversaire perdue :", reason);
            monitor = null;
            conn = null;
            c.close();
            if (connectionLostHandler) connectionLostHandler(reason);
        }
    });
}

function stopMonitor() {
    if (monitor) monitor.stop();
    monitor = null;
}

/**
 * Crée une salle multijoueur PeerJS et attend la connexion d'un adversaire
 * @param {Function} onRoomCreated : Callback recevant le code de la salle généré
 * @param {Function} onPlayerJoined : Callback appelé à la connexion du client
 * @param {Function} onDataReceived : Callback traitant les données reçues
 * @param {Function} [onError] : Callback recevant l'erreur PeerJS
 */
export async function hostGame(onRoomCreated, onPlayerJoined, onDataReceived, onError, attempt = 0) {
    closeNetwork();
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    let p;
    try {
        p = await createPeer('bpm-' + code);
    } catch (err) {
        console.error("Création de la salle impossible :", err);
        if (onError) onError(err);
        return;
    }
    if (!p) return;

    p.on('error', (err) => {
        console.error("Erreur PeerJS (Host):", err);
        // Code déjà pris par une autre salle : on en tire un autre
        if (err.type === 'unavailable-id' && attempt < 5) {
            hostGame(onRoomCreated, onPlayerJoined, onDataReceived, onError, attempt + 1);
            return;
        }
        // Erreurs sans gravité pour l'hôte (ex. un client qui abandonne)
        if (err.type === 'peer-unavailable' || conn) return;
        if (onError) onError(err);
    });

    // Quand la salle est prête ('open' revient aussi à chaque reconnexion au serveur PeerJS)
    p.on('open', () => {
        if (!conn) onRoomCreated(code);
    });

    // Quand un joueur se connecte
    p.on('connection', (connection) => {
        if (conn) { connection.close(); return; } // salle déjà pleine
        conn = connection;

        // Tentative de connexion qui n'aboutit pas : on libère la salle
        const timer = setTimeout(() => {
            if (conn === connection && !connection.open) { conn = null; connection.close(); }
        }, CONNECT_TIMEOUT_MS);

        connection.on('open', () => {
            clearTimeout(timer);
            if (conn !== connection) { connection.close(); return; }
            startMonitor(connection, onDataReceived);
            onPlayerJoined();
        });
        connection.on('close', () => {
            clearTimeout(timer);
            if (conn === connection && !monitor) conn = null; // fermée avant la partie
        });
    });
}

/**
 * Rejoint une salle multijoueur existante via son code
 * @param {string} code : Code à 4 chiffres de la salle
 * @param {Function} onConnected : Callback appelé une fois connecté à l'hôte
 * @param {Function} onDataReceived : Callback traitant les données reçues
 * @param {Function} [onError] : Callback recevant l'erreur ({type})
 */
export async function joinGame(code, onConnected, onDataReceived, onError) {
    closeNetwork();
    if (!navigator.onLine) {
        if (onError) onError({ type: 'offline' });
        return;
    }
    let p;
    try {
        p = await createPeer();
    } catch (err) {
        console.error("Connexion impossible :", err);
        if (onError) onError(err);
        return;
    }
    if (!p) return;

    p.on('error', (err) => {
        console.error("Erreur PeerJS (Client):", err);
        if (conn && conn.open) return; // la partie continue, la surveillance s'en charge
        closeNetwork();
        if (onError) onError(err);
    });

    p.on('open', () => {
        // Simple reconnexion au serveur PeerJS : ne pas remplacer la liaison de la partie en cours
        if (conn) return;
        const c = p.connect('bpm-' + String(code).trim(), { reliable: true });
        conn = c;

        // L'hôte existe mais la liaison ne s'établit pas (NAT, pare-feu, quota relais...)
        const timer = setTimeout(() => {
            if (conn !== c || c.open) return;
            console.error("Erreur PeerJS (Client): liaison avec l'hôte impossible (délai dépassé)");
            const reason = relayBudgetExceeded() ? 'relay-limit' : 'connection-timeout';
            closeNetwork();
            if (onError) onError({ type: reason });
        }, CONNECT_TIMEOUT_MS);

        c.on('open', () => {
            clearTimeout(timer);
            if (conn !== c) return;
            startMonitor(c, onDataReceived);
            onConnected();
        });
    });
}

/**
 * Envoie un objet de données à l'adversaire connecté
 * @param {Object} data : Données à transmettre
 */
export function sendData(data) {
    if (!conn || !conn.open) return;
    try {
        if (JSON.stringify(data).length > MAX_MESSAGE_SIZE) {
            console.error("Message réseau trop volumineux, non envoyé :", data.type);
            return;
        }
        conn.send(data);
    } catch (e) {
        console.error("Envoi réseau impossible :", e);
    }
}

/**
 * Ferme la connexion active et détruit l'instance PeerJS (fermeture volontaire : aucun callback)
 */
export function closeNetwork() {
    session++;
    stopMonitor();
    const c = conn;
    conn = null;
    if (c) c.close();
    if (peer) peer.destroy();
    peer = null;
}
