// --- FOND : CIEL NOCTURNE BLEU FONCÉ ---
// Une couche fixe (dégradé, étoiles, îlots lointains) pré-dessinée hors écran,
// et une couche animée légère (étoiles scintillantes, nuages qui dérivent).

import { ThemeColors } from '../core/config.js';
import { seededRandom } from './projection.js';
import { withAlpha } from './color.js';

/** Couleurs du ciel (lues dans le CSS) */
const SkyColors = {
    get top()    { return ThemeColors.get('--sky-top', '#1E2A52'); },
    get bottom() { return ThemeColors.get('--sky-bottom', '#0E1430'); },
    get star()   { return ThemeColors.get('--sky-star', '#F3E5C2'); },
    get cloud()  { return ThemeColors.get('--sky-cloud', '#3A4A80'); },
    get far()    { return ThemeColors.get('--sky-far-island', '#2A3766'); }
};

export default class SkyBackground {
    constructor() {
        this.canvas = document.createElement("canvas");
        this.width = 0;
        this.height = 0;
        this.twinkles = [];
        this.clouds = [];
    }

    /**
     * Pré-dessine la couche fixe pour une taille d'écran
     * @param {number} w : Largeur (px CSS)
     * @param {number} h : Hauteur (px CSS)
     * @param {number} dpr : Densité de pixels
     */
    resize(w, h, dpr) {
        this.width = w;
        this.height = h;
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        const bg = this.canvas.getContext("2d", { alpha: false });   // Opaque : recopié sans mélange à chaque image
        bg.setTransform(dpr, 0, 0, dpr, 0, 0);
        const rand = seededRandom(42);

        // Dégradé du ciel
        const grad = bg.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, SkyColors.top);
        grad.addColorStop(1, SkyColors.bottom);
        bg.fillStyle = grad;
        bg.fillRect(0, 0, w, h);

        // Étoiles fixes (petits carrés façon pixel)
        const count = Math.floor((w * h) / 4200);
        bg.fillStyle = SkyColors.star;
        for (let i = 0; i < count; i++) {
            const s = rand() < 0.85 ? 1.5 : 2.5;
            bg.globalAlpha = 0.25 + rand() * 0.5;
            bg.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), s, s);
        }
        bg.globalAlpha = 1;

        // Îlots lointains (silhouettes)
        for (let i = 0; i < 4; i++) {
            const x = rand() * w, y = h * (0.15 + rand() * 0.75), s = 14 + rand() * 22;
            bg.fillStyle = SkyColors.far;
            bg.beginPath();
            bg.moveTo(x - s, y);
            bg.lineTo(x, y - s * 0.45);
            bg.lineTo(x + s, y);
            bg.lineTo(x + s * 0.3, y + s * 0.4);
            bg.lineTo(x, y + s * 1.1);
            bg.lineTo(x - s * 0.4, y + s * 0.35);
            bg.closePath();
            bg.fill();
        }

        // Étoiles scintillantes et nuages (couche animée)
        this.twinkles = Array.from({ length: Math.max(8, Math.floor(count / 10)) }, () => ({
            x: rand() * w, y: rand() * h, phase: rand() * Math.PI * 2, size: 2 + rand() * 2
        }));
        this.clouds = Array.from({ length: 5 }, () => ({
            x: rand() * w, y: h * (0.1 + rand() * 0.85), w: 80 + rand() * 120, speed: 4 + rand() * 8, color: withAlpha(SkyColors.cloud, 0.12 + rand() * 0.12)
        }));
    }

    /**
     * Dessine le fond (couche fixe + couche animée)
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique (transformé en px CSS)
     * @param {number} [t=Date.now()] : Temps en millisecondes
     */
    draw(ctx, t = Date.now()) {
        ctx.drawImage(this.canvas, 0, 0, this.width, this.height);

        // Nuages qui dérivent lentement
        this.clouds.forEach(c => {
            const x = ((c.x + t / 1000 * c.speed) % (this.width + c.w * 2)) - c.w;
            ctx.fillStyle = c.color;
            ctx.beginPath();
            ctx.ellipse(x, c.y, c.w * 0.5, c.w * 0.14, 0, 0, Math.PI * 2);
            ctx.ellipse(x - c.w * 0.18, c.y - c.w * 0.08, c.w * 0.22, c.w * 0.12, 0, 0, Math.PI * 2);
            ctx.ellipse(x + c.w * 0.14, c.y - c.w * 0.1, c.w * 0.18, c.w * 0.11, 0, 0, Math.PI * 2);
            ctx.fill();
        });

        // Étoiles en croix qui scintillent
        ctx.fillStyle = SkyColors.star;
        this.twinkles.forEach(s => {
            const k = 0.5 + 0.5 * Math.sin(t / 700 + s.phase);
            ctx.globalAlpha = 0.2 + k * 0.7;
            const len = s.size * (0.6 + k * 0.8);
            ctx.fillRect(s.x - len, s.y - 0.75, len * 2, 1.5);
            ctx.fillRect(s.x - 0.75, s.y - len, 1.5, len * 2);
        });
        ctx.globalAlpha = 1;
    }
}
