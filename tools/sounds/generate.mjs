// --- FABRIQUE LES SONS DU JEU : npm run sounds ---
// Lit sounds.mjs, assemble les couches de chaque son (jsfxr ou fichiers de sources/), règle son volume et l'écrit dans assets/sounds/<nom>.wav.
// jsfxr ne sert qu'ici (devDependency) : le jeu publié ne charge que les fichiers .wav.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { jsfxr } from 'jsfxr';
import RIFFWAVE from 'jsfxr/riffwave';
import { LEVEL, SOUNDS } from './sounds.mjs';

const OUT = new URL('../../assets/sounds/', import.meta.url);
const SOURCES = new URL('./sources/', import.meta.url);
const RATE = 22050;
const MAX_PEAK = 0.6;    // Au-delà, plusieurs sons joués ensemble satureraient
const { Params, SoundEffect } = jsfxr;

const getPeak = samples => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

/**
 * Filtre du 2e ordre
 * @param {number[]} samples : Échantillons
 * @param {number[]} coefs : b0, b1, b2, a0, a1, a2
 * @return {number[]} Échantillons filtrés
 */
function filter(samples, [b0, b1, b2, a0, a1, a2]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return samples.map(x => {
        const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        return y;
    });
}

/** Coupe les graves sous 500 Hz, comme un haut-parleur de téléphone */
function toPhone(samples) {
    const w = 2 * Math.PI * 500 / RATE, c = Math.cos(w), q = Math.sin(w) / Math.SQRT2;
    return filter(samples, [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + q, -2 * c, 1 - q]);
}

/** Coupe les aigus au-dessus de `cutoff` Hz */
function toSoft(samples, cutoff) {
    const w = 2 * Math.PI * cutoff / RATE, c = Math.cos(w), q = Math.sin(w) / Math.SQRT2;
    return filter(samples, [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + q, -2 * c, 1 - q]);
}

/** Renforce les aigus de 4 dB : l'oreille y est plus sensible (pondération K de la norme de volume BS.1770) */
function toEar(samples) {
    const A = 10 ** (4 / 40), w = 2 * Math.PI * 1682 / RATE, c = Math.cos(w), q = Math.sin(w) / Math.SQRT2 * Math.sqrt(A) * 2;
    return filter(samples, [
        A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q),
        A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q
    ]);
}

/** Niveau des 100 ms les plus fortes, en dB (l'oreille juge un son bref sur cette durée environ) */
function getLoudest(samples) {
    const size = Math.round(0.1 * RATE);
    let sum = 0, max = 0;
    samples.forEach((v, i) => {
        sum += v * v - (i >= size ? samples[i - size] ** 2 : 0);
        max = Math.max(max, sum);
    });
    return 10 * Math.log10(max / size);
}

/**
 * Volume perçu : moyenne entre un casque (ou des enceintes) et un téléphone, pour rester équilibré sur les deux
 * @param {number[]} samples : Échantillons
 * @return {number} Niveau, en dB
 */
function getLevel(samples) {
    const ear = toEar(samples);
    return (getLoudest(ear) + getLoudest(toPhone(ear))) / 2;
}

/**
 * Lit un fichier de sources/ (WAV mono 44,1 kHz 16 bits), ramené à RATE et au volume maximal 1
 * @param {string} file : Nom du fichier
 * @return {number[]} Échantillons
 */
function readSource(file) {
    const wav = readFileSync(new URL(file, SOURCES));
    const fmt = wav.indexOf('fmt '), data = wav.indexOf('data');
    if (wav.readUInt16LE(fmt + 10) !== 1 || wav.readUInt32LE(fmt + 12) !== RATE * 2 || wav.readUInt16LE(fmt + 22) !== 16) {
        throw new Error(`${file} : WAV mono 44,1 kHz 16 bits attendu`);
    }
    const end = Math.min(wav.length, data + 8 + wav.readUInt32LE(data + 4));
    const samples = [];
    for (let i = data + 8; i + 3 < end; i += 4) samples.push((wav.readInt16LE(i) + wav.readInt16LE(i + 2)) / 65536);
    const peak = getPeak(samples);
    return samples.map(v => v / peak);
}

/**
 * Synthétise une couche, ramenée au volume maximal 1
 * @param {string} name : Nom du son (messages d'erreur)
 * @param {Object} settings : Paramètres jsfxr
 * @return {number[]} Échantillons
 */
function render(name, settings) {
    const params = new Params();
    const unknown = Object.entries(settings).filter(([key, value]) => !(key in params) || !Number.isFinite(value));
    if (unknown.length) throw new Error(`${name} : paramètre invalide (${unknown.map(([key]) => key).join(', ')})`);

    // Hasard toujours identique (sons à base de bruit) : relancer le script redonne les mêmes fichiers
    let seed = 1;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    Object.assign(params, settings, { sound_vol: 0.1, sample_rate: RATE, sample_size: 16 });
    const samples = new SoundEffect(params).getRawBuffer().normalized;
    const peak = getPeak(samples);
    return samples.map(v => v / peak);
}

mkdirSync(OUT, { recursive: true });
for (const [name, { level = LEVEL, drive, lowpass, layers, ...single }] of Object.entries(SOUNDS)) {
    let mix = [];
    for (const { gain = 1, at = 0, file, ...settings } of layers || [single]) {
        const start = Math.round(at * RATE);
        (file ? readSource(file) : render(name, settings)).forEach((v, i) => { mix[start + i] = (mix[start + i] || 0) + v * gain; });
    }
    mix = Array.from(mix, v => v || 0);
    if (drive) {
        const max = getPeak(mix);
        mix = mix.map(v => Math.tanh(v / max * drive));
    }
    if (lowpass) mix = toSoft(mix, lowpass);

    const scale = 10 ** ((level - getLevel(mix)) / 20);
    const peak = scale * getPeak(mix);
    if (peak > MAX_PEAK) throw new Error(`${name} : pic de ${peak.toFixed(2)}, baisser level ou les graves`);
    const bytes = mix.flatMap(v => {
        const sample = Math.round(v * scale * 32767);
        return [sample & 0xFF, (sample >> 8) & 0xFF];
    });
    const wave = new RIFFWAVE();
    wave.header.sampleRate = RATE;
    wave.header.bitsPerSample = 16;
    wave.Make(bytes);
    const output = Buffer.from(wave.dataURI.split(',')[1], 'base64');
    writeFileSync(new URL(`${name}.wav`, OUT), output);
    console.log(`${name.padEnd(8)} ${level} dB  ${(mix.length / RATE).toFixed(2)} s  ${(output.length / 1024).toFixed(1)} Ko  pic ${peak.toFixed(2)}`);
}
