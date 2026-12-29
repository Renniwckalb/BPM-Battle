// --- ONGLET « EFFETS » DES PARAMÈTRES ---
// Un curseur par réglage (js/core/effectSettings.js), avec un aperçu : relâcher un curseur joue l'effet réglé.

import { DOM } from './dom.js';
import { Effects, effects } from '../render/effects.js';
import { drawCharacter, normalizeAppearance } from '../render/character/index.js';
import { loadProfile } from '../core/profile.js';
import {
    EFFECT_MAX, canVibrate, getEffectPercent, getEffectPower, onEffectsChange, resetEffects, setEffectPercent, vibrate
} from '../core/effectSettings.js';

const PREVIEW_MS = 1100;

/**
 * Aperçu : un personnage qui prend un coup
 * @param {HTMLCanvasElement} canvas : Canvas de l'aperçu
 * @return {{draw: Function, hit: Function}} Contrôle de l'aperçu
 */
function createPreview(canvas) {
    const ctx = canvas.getContext("2d");
    const fx = new Effects();   // Séparé de celui du combat, sans son
    const tile = { active: true, height: 1 };
    const grid = { x: 0, y: 0, cellSize: 0, getTile: () => tile, getCellCenter: () => ({ x: grid.x, y: grid.y }) };
    let appearance = normalizeAppearance();
    let start = 0, last = 0, frame = null;

    /** Dessine une image, et la suivante tant que l'effet dure */
    function draw() {
        frame = null;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const now = performance.now(), dt = Math.min(100, now - last), age = now - start;
        last = now;
        const playing = start > 0 && age < PREVIEW_MS;
        grid.cellSize = h * 0.55;   // Le chiffre volant reste dans le cadre
        grid.x = w / 2;
        grid.y = h * 0.84;
        const shake = fx.getShake(dt);
        ctx.translate(shake.x, shake.y);
        const tremble = playing && age < 300 ? Math.sin(age / 300 * Math.PI * 7) * (1 - age / 300) * h * 0.06 * getEffectPower("visual") : 0;
        drawCharacter(ctx, { x: grid.x + tremble, y: grid.y, size: h * 0.42, appearance, hurt: playing && age < 150 });
        fx.draw(ctx, dt);
        if (playing) frame = requestAnimationFrame(draw);
    }

    return {
        /** Affiche le personnage du joueur, au repos */
        draw() {
            appearance = normalizeAppearance(loadProfile().appearance);
            if (frame === null) draw();
        },
        /** Joue l'effet d'un coup reçu */
        hit() {
            const player = { grid, col: 0, row: 0, hp: 1, color: appearance.color };
            start = last = performance.now();
            fx.clear();
            fx.strike(grid, [{ col: 0, row: 0 }], true);
            fx.damage(player, 1);
            if (frame === null) draw();
        }
    };
}

/**
 * Initialise l'onglet des effets
 * @return {{refresh: Function}} refresh() : à appeler quand l'onglet s'affiche
 */
export function setupEffectsPanel() {
    const preview = createPreview(DOM.effectsPreview);
    const tests = {
        visual: () => preview.hit(),
        sound: () => { effects.audio?.init(); effects.audio?.play("hurt"); },
        vibration: () => vibrate([50])
    };
    const rows = DOM.effectRows.map(row => ({
        name: row.dataset.effect,
        row,
        input: row.querySelector("input"),
        output: row.querySelector("output")
    }));

    rows.forEach(({ name, input }) => {
        input.max = EFFECT_MAX[name];
        input.addEventListener("input", () => setEffectPercent(name, Number(input.value)));
        input.addEventListener("change", () => tests[name]());
    });
    DOM.btnResetEffects.addEventListener("click", () => {
        resetEffects();
        preview.hit();
    });

    /** Aligne les curseurs sur les réglages */
    function refreshRows() {
        rows.forEach(({ name, row, input, output }) => {
            const percent = getEffectPercent(name);
            input.value = percent;
            input.style.setProperty("--fill", `${percent / EFFECT_MAX[name] * 100}%`);
            output.textContent = `${percent} %`;
            input.setAttribute("aria-valuetext", output.textContent);
            if (name === "vibration") row.hidden = !canVibrate();
        });
    }
    onEffectsChange(refreshRows);
    refreshRows();

    return {
        refresh() {
            refreshRows();
            preview.draw();
        }
    };
}
