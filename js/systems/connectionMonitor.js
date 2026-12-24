// --- SURVEILLANCE D'UNE LIAISON OUVERTE ---
// Un appareil qui perd le réseau ne ferme pas proprement la liaison : sans battement
// de cœur, l'autre joueur attendrait ~30 s avant de s'en rendre compte.
// Surveille aussi le flood et la consommation du relais TURN.

import { RELAY_SESSION_BUDGET, addRelayUsage, relayBudgetExceeded } from './relay.js';

const HEARTBEAT_INTERVAL_MS = 2000;
const HEARTBEAT_TIMEOUT_MS = 10000;
const MAX_MESSAGES_PER_SECOND = 30;              // au-delà : liaison coupée (flood)
const STATS_INTERVAL_MS = 5000;

export default class ConnectionMonitor {
    /**
     * Commence à surveiller une liaison
     * @param {Object} connection : DataConnection PeerJS ouverte
     * @param {Object} handlers
     * @param {Function} handlers.onData : Reçoit les messages utiles (hors battements de cœur)
     * @param {Function} handlers.onLost : Reçoit la raison ('closed', 'timeout', 'relay-limit', 'flood'), une seule fois
     */
    constructor(connection, { onData, onLost }) {
        this.connection = connection;
        this.onData = onData;
        this.onLost = onLost;
        this.active = true;

        this.lastSeen = Date.now();
        this.windowStart = Date.now();
        this.windowCount = 0;
        this.relayed = false;
        this.lastBytes = 0;
        this.sessionRelayBytes = 0;

        connection.on('data', (data) => this.receive(data));
        connection.on('close', () => this.lose('closed'));
        connection.on('error', (err) => {
            console.error("Erreur liaison PeerJS :", err);
            this.lose('closed');
        });

        this.timers = [
            setInterval(() => this.heartbeat(), HEARTBEAT_INTERVAL_MS),
            setInterval(() => this.updateRelayStats(), STATS_INTERVAL_MS)
        ];
    }

    /**
     * Arrête la surveillance (fermeture volontaire : onLost n'est pas appelé)
     */
    stop() {
        this.active = false;
        this.timers.forEach(clearInterval);
    }

    /**
     * Arrête la surveillance et signale la perte de la liaison
     * @param {string} reason : Raison transmise à onLost
     */
    lose(reason) {
        if (!this.active) return; // déjà fermée ou perdue
        this.stop();
        this.onLost(reason);
    }

    /**
     * Filtre un message reçu (flood, battement de cœur) avant de le transmettre au jeu
     * @param {Object} data : Message reçu
     */
    receive(data) {
        if (!this.active) return;
        const now = Date.now();
        this.lastSeen = now;

        // Anti-flood : trop de messages par seconde = client anormal
        if (now - this.windowStart >= 1000) { this.windowStart = now; this.windowCount = 0; }
        if (++this.windowCount > MAX_MESSAGES_PER_SECOND) { this.lose('flood'); return; }

        if (!data || typeof data !== 'object') return;
        if (data.type === 'ping') return;
        this.onData(data);
    }

    /**
     * Envoie un battement de cœur, ou déclare la liaison perdue si l'adversaire ne répond plus
     */
    heartbeat() {
        if (Date.now() - this.lastSeen > HEARTBEAT_TIMEOUT_MS) { this.lose('timeout'); return; }
        try { this.connection.send({ type: 'ping' }); } catch (e) { /* géré par le timeout */ }
    }

    /**
     * Mesure les octets échangés via TURN depuis le dernier relevé et applique les plafonds
     */
    async updateRelayStats() {
        const pc = this.connection.peerConnection;
        if (!pc) return;
        let stats;
        try { stats = await pc.getStats(); } catch (e) { return; }
        if (!this.active) return;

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
        const delta = Math.max(0, total - this.lastBytes);
        this.lastBytes = total;

        if (relayed && !this.relayed) console.info("Liaison relayée par le serveur TURN.");
        this.relayed = relayed;
        if (!relayed) return;

        this.sessionRelayBytes += delta;
        addRelayUsage(delta);
        if (this.sessionRelayBytes > RELAY_SESSION_BUDGET || relayBudgetExceeded()) {
            this.lose('relay-limit');
        }
    }
}
