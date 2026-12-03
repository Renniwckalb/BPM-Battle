// --- GESTION DU RÉSEAU (PeerJS) ---
let peer = null;
let conn = null;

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

// Délai max pour établir la liaison avec l'hôte (le relais TURN peut prendre quelques secondes)
const CONNECT_TIMEOUT_MS = 20000;

// --- DÉTECTION DES DÉCONNEXIONS ---
// Un appareil qui perd le réseau ne ferme pas proprement la liaison : sans battement
// de cœur, l'autre joueur attendrait ~30 s avant de s'en rendre compte.
const HEARTBEAT_INTERVAL_MS = 2000;
const HEARTBEAT_TIMEOUT_MS = 10000;

// --- LIMITES DE CONSOMMATION DU RELAIS TURN ---
// Une partie normale échange quelques Ko : ces plafonds ne gênent jamais un vrai joueur
// mais empêchent un client modifié ou bogué de vider le quota mensuel Metered (20 Go).
const RELAY_MONTHLY_BUDGET = 50 * 1024 * 1024;   // par appareil et par mois
const RELAY_SESSION_BUDGET = 5 * 1024 * 1024;    // par partie relayée
const MAX_MESSAGE_SIZE = 16 * 1024;              // taille max d'un message (octets JSON)
const MAX_MESSAGES_PER_SECOND = 30;              // au-delà : liaison coupée (flood)
const STATS_INTERVAL_MS = 5000;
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

function addRelayUsage(bytes) {
    if (bytes <= 0) return;
    const usage = readRelayUsage();
    usage.bytes += bytes;
    try { localStorage.setItem(RELAY_USAGE_KEY, JSON.stringify(usage)); } catch (e) { /* ignoré */ }
}

function relayBudgetExceeded() {
    return readRelayUsage().bytes >= RELAY_MONTHLY_BUDGET;
}

/**
 * Récupère (une seule fois) la liste des serveurs ICE, TURN compris si le quota le permet
 * @return {Promise<Array>} Tableau iceServers pour RTCPeerConnection
 */
function getIceServers() {
    if (!TURN_CREDENTIALS_URL || relayBudgetExceeded()) {
        if (TURN_CREDENTIALS_URL) console.warn("Quota relais TURN de l'appareil atteint ce mois-ci : STUN seul.");
        return Promise.resolve(STUN_SERVERS);
    }
    if (!iceServersPromise) {
        iceServersPromise = (async () => {
            try {
                const res = await fetch(TURN_CREDENTIALS_URL, { cache: 'no-store' });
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
        if (p === peer && !p.destroyed) p.reconnect();
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && peer && peer.disconnected && !peer.destroyed) {
        peer.reconnect();
    }
});

// --- SURVEILLANCE D'UNE LIAISON OUVERTE ---
let monitor = null;

/**
 * Coupe la liaison active et prévient le jeu (une seule fois par liaison)
 * @param {Object} c : DataConnection concernée
 * @param {string} reason : Raison transmise au callback
 */
function loseConnection(c, reason) {
    if (conn !== c) return; // déjà fermée volontairement ou remplacée
    console.warn("Liaison avec l'adversaire perdue :", reason);
    stopMonitor();
    conn = null;
    c.close();
    if (connectionLostHandler) connectionLostHandler(reason);
}

/**
 * Lance le battement de cœur, le contrôle anti-flood et le suivi de consommation TURN
 * @param {Object} c : DataConnection ouverte
 * @param {Function} onDataReceived : Callback du jeu pour les messages utiles
 */
function startMonitor(c, onDataReceived) {
    stopMonitor();
    const m = {
        lastSeen: Date.now(),
        windowStart: Date.now(),
        windowCount: 0,
        relayed: false,
        lastBytes: 0,
        sessionRelayBytes: 0,
        timers: []
    };
    monitor = m;

    c.on('data', (data) => {
        m.lastSeen = Date.now();

        // Anti-flood : trop de messages par seconde = client anormal
        const now = Date.now();
        if (now - m.windowStart >= 1000) { m.windowStart = now; m.windowCount = 0; }
        if (++m.windowCount > MAX_MESSAGES_PER_SECOND) { loseConnection(c, 'flood'); return; }

        if (!data || typeof data !== 'object') return;
        if (data.type === 'ping') return;
        onDataReceived(data);
    });

    c.on('close', () => loseConnection(c, 'closed'));
    c.on('error', (err) => {
        console.error("Erreur liaison PeerJS :", err);
        loseConnection(c, 'closed');
    });

    // Battement de cœur
    m.timers.push(setInterval(() => {
        if (conn !== c) return;
        if (Date.now() - m.lastSeen > HEARTBEAT_TIMEOUT_MS) { loseConnection(c, 'timeout'); return; }
        try { c.send({ type: 'ping' }); } catch (e) { /* géré par le timeout */ }
    }, HEARTBEAT_INTERVAL_MS));

    // Suivi des octets passant par le relais TURN
    m.timers.push(setInterval(() => updateRelayStats(c, m), STATS_INTERVAL_MS));
}

/**
 * Mesure les octets échangés via TURN depuis le dernier relevé et applique les plafonds
 */
async function updateRelayStats(c, m) {
    const pc = c.peerConnection;
    if (!pc || conn !== c) return;
    let stats;
    try { stats = await pc.getStats(); } catch (e) { return; }

    let pair = null;
    stats.forEach((s) => {
        if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId);
    });
    if (!pair) {
        stats.forEach((s) => {
            if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s;
        });
    }
    if (!pair) return;

    const local = stats.get(pair.localCandidateId);
    const remote = stats.get(pair.remoteCandidateId);
    const relayed = (local && local.candidateType === 'relay') || (remote && remote.candidateType === 'relay');
    const total = (pair.bytesSent || 0) + (pair.bytesReceived || 0);
    const delta = Math.max(0, total - m.lastBytes);
    m.lastBytes = total;

    if (relayed && !m.relayed) console.info("Liaison relayée par le serveur TURN.");
    m.relayed = relayed;
    if (!relayed) return;

    m.sessionRelayBytes += delta;
    addRelayUsage(delta);
    if (m.sessionRelayBytes > RELAY_SESSION_BUDGET || relayBudgetExceeded()) {
        loseConnection(c, 'relay-limit');
    }
}

function stopMonitor() {
    if (!monitor) return;
    monitor.timers.forEach(clearInterval);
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
    const p = await createPeer('bpm-' + code);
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

    // Quand la salle est prête
    p.on('open', () => {
        onRoomCreated(code);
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
            if (conn !== connection) return;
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
    const p = await createPeer();
    if (!p) return;

    p.on('error', (err) => {
        console.error("Erreur PeerJS (Client):", err);
        if (conn && conn.open) return; // la partie continue, la surveillance s'en charge
        closeNetwork();
        if (onError) onError(err);
    });

    p.on('open', () => {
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

/**
 * Vérifie si une connexion pair-à-pair est active
 * @return {boolean} Vrai si connecté à un pair
 */
export function isConnected() {
    return conn !== null;
}
