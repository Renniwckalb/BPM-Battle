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
 * Crée une salle multijoueur PeerJS et attend la connexion d'un adversaire
 * @param {Function} onRoomCreated : Callback recevant le code de la salle généré
 * @param {Function} onPlayerJoined : Callback appelé à la connexion du client
 * @param {Function} onDataReceived : Callback traitant les données reçues
 */
export function hostGame(onRoomCreated, onPlayerJoined, onDataReceived) {
    let code = Math.floor(1000 + Math.random() * 9000).toString();
    peer = new Peer('bpm-' + code, peerOptions);
    
    peer.on('error', (err) => {
        console.error("Erreur PeerJS (Host):", err);
    });

    // Quand la salle est prête
    peer.on('open', () => {
        onRoomCreated(code);
    });

    // Quand un joueur se connecte
    peer.on('connection', (connection) => {
        conn = connection;
        
        conn.on('open', () => {
            conn.on('data', onDataReceived);
            onPlayerJoined();
        });
    });
}

/**
 * Rejoint une salle multijoueur existante via son code
 * @param {string} code : Code à 4 chiffres de la salle
 * @param {Function} onConnected : Callback appelé une fois connecté à l'hôte
 * @param {Function} onDataReceived : Callback traitant les données reçues
 */
export function joinGame(code, onConnected, onDataReceived) {
    peer = new Peer(peerOptions);
    
    peer.on('error', (err) => {
        console.error("Erreur PeerJS (Client):", err);
    });
    
    peer.on('open', () => {
        conn = peer.connect('bpm-' + code);
        
        conn.on('open', () => {
            conn.on('data', onDataReceived);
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