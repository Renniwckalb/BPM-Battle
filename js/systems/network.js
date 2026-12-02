// --- GESTION DU RÉSEAU (PeerJS) ---
let peer = null;
let conn = null;

// Configuration explicite contre Safari
const peerOptions = {
    config: {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' }
        ]
    }
};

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

/**
 * Crée une salle multijoueur PeerJS et attend la connexion d'un adversaire
 * @param {Function} onRoomCreated : Callback recevant le code de la salle généré
 * @param {Function} onPlayerJoined : Callback appelé à la connexion du client
 * @param {Function} onDataReceived : Callback traitant les données reçues
 * @param {Function} [onError] : Callback recevant l'erreur PeerJS
 */
export function hostGame(onRoomCreated, onPlayerJoined, onDataReceived, onError, attempt = 0) {
    closeNetwork();
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    const p = new Peer('bpm-' + code, peerOptions);
    peer = p;
    keepAlive(p);

    p.on('error', (err) => {
        console.error("Erreur PeerJS (Host):", err);
        // Code déjà pris par une autre salle : on en tire un autre
        if (err.type === 'unavailable-id' && attempt < 5) {
            hostGame(onRoomCreated, onPlayerJoined, onDataReceived, onError, attempt + 1);
            return;
        }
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

        conn.on('open', () => {
            conn.on('data', onDataReceived);
            onPlayerJoined();
        });
        conn.on('close', () => { if (conn === connection) conn = null; });
    });
}

/**
 * Rejoint une salle multijoueur existante via son code
 * @param {string} code : Code à 4 chiffres de la salle
 * @param {Function} onConnected : Callback appelé une fois connecté à l'hôte
 * @param {Function} onDataReceived : Callback traitant les données reçues
 * @param {Function} [onError] : Callback recevant l'erreur PeerJS
 */
export function joinGame(code, onConnected, onDataReceived, onError) {
    closeNetwork();
    const p = new Peer(peerOptions);
    peer = p;
    keepAlive(p);

    p.on('error', (err) => {
        console.error("Erreur PeerJS (Client):", err);
        // Le client n'a plus de raison d'exister si l'hôte est introuvable
        if (err.type === 'peer-unavailable') closeNetwork();
        if (onError) onError(err);
    });

    p.on('open', () => {
        const c = p.connect('bpm-' + String(code).trim(), { reliable: true });
        conn = c;

        c.on('open', () => {
            c.on('data', onDataReceived);
            onConnected();
        });
    });
}

/**
 * Envoie un objet de données à l'adversaire connecté
 * @param {Object} data : Données à transmettre
 */
export function sendData(data) {
    if (conn) {
        conn.send(data);
    }
}

/**
 * Ferme la connexion active et détruit l'instance PeerJS
 */
export function closeNetwork() {
    if (conn) conn.close();
    if (peer) peer.destroy();
    peer = null;
    conn = null;
}

/**
 * Vérifie si une connexion pair-à-pair est active
 * @return {boolean} Vrai si connecté à un pair
 */
export function isConnected() {
    return conn !== null;
}