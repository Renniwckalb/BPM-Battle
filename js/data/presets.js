import { bpmToMs } from '../core/tempo.js';

// --- PRÉRÉGLAGES DE RÈGLES ---
// Cartes : voir maps.js

// Regles de jeu (BPM_TEMPO en ms par temps, défini à partir d'un tempo en BPM)
export const GamePresets = {
    classique: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 1,
        COST_SPECIAL_ATTACK: 3,
        COST_ULTIMATE: 6,
        MODE_BPM: false,
        BPM_TEMPO: bpmToMs(60),
        BPM_QUEUE_SIZE: 0,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true
    },
    bpmRapide: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 0,
        COST_SPECIAL_ATTACK: 1,
        COST_ULTIMATE: 2,
        MODE_BPM: true,
        BPM_TEMPO: bpmToMs(80),
        BPM_QUEUE_SIZE: 1,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true
    },
    bpmTutoriel: {
        MAX_HP: 3,
        COST_NORMAL_ATTACK: 1,
        COST_SPECIAL_ATTACK: 3,
        COST_ULTIMATE: 6,
        MODE_BPM: true,
        BPM_TEMPO: bpmToMs(60),
        BPM_QUEUE_SIZE: 2,
        BPM_QUEUE_DETAILED: false,
        LIMITED_MOVE_RANGE: false,
        FALL_DAMAGE: true
    }
};
