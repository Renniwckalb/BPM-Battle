import { bpmToMs } from '../core/tempo.js';
import { HEIGHT_RULES } from '../core/config.js';

// --- PRÉRÉGLAGES DE RÈGLES ---
// Cartes : voir maps.js

// Regles de jeu (BPM_TEMPO en ms par temps, défini à partir d'un tempo en BPM)
export const GamePresets = {
    // Le jeu le plus simple : ni parade, ni règle de hauteur, ni portée limitée
    classique: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 1,
        COST_SPECIAL_ATTACK: 3,
        COST_ULTIMATE: 6,
        PARRIES: 0,
        MODE_BPM: false,
        BPM_TEMPO: bpmToMs(60),
        BPM_QUEUE_SIZE: 0,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true,
        ...HEIGHT_RULES,
        HEIGHT_ACCURACY: false
    },
    bpmRapide: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 0,
        COST_SPECIAL_ATTACK: 1,
        COST_ULTIMATE: 2,
        PARRIES: 0,
        MODE_BPM: true,
        BPM_TEMPO: bpmToMs(80),
        BPM_QUEUE_SIZE: 1,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true,
        ...HEIGHT_RULES,
        HEIGHT_ACCURACY: false
    },
    // Terrain à étages : hauteur, portée limitée et parade réunies. Seul préréglage qui choisit aussi la carte
    tactique: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 1,
        COST_SPECIAL_ATTACK: 3,
        COST_ULTIMATE: 6,
        PARRIES: 3,
        MODE_BPM: false,
        BPM_TEMPO: bpmToMs(60),
        BPM_QUEUE_SIZE: 0,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: true,
        FALL_DAMAGE: true,
        ...HEIGHT_RULES,
        HEIGHT_ACCURACY: true,
        MAP_LAYOUT: "arenaLayout"
    },
    bpmTutoriel: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 1,
        COST_SPECIAL_ATTACK: 3,
        COST_ULTIMATE: 6,
        PARRIES: 0,
        MODE_BPM: true,
        BPM_TEMPO: bpmToMs(60),
        BPM_QUEUE_SIZE: 2,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true,
        ...HEIGHT_RULES,
        HEIGHT_ACCURACY: false
    }
};
