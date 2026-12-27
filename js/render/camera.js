// --- CAMÉRA (zoom / dézoom animés) ---
// Transforme le monde (îles, file BPM, métronome) : écran = monde * scale + (tx, ty).
// Au repos (aucun cadrage demandé), la caméra revient à l'identité. Le ciel n'est pas concerné.

export const CAMERA = {
    EASE_MS: 260,      // Constante de temps de l'animation (plus grand = plus doux)
    MAX_SCALE: 2.2,    // Zoom maximal
    PAD: 0.12          // Marge autour de la zone cadrée (fraction de sa taille)
};

export default class Camera {
    constructor() {
        this.scale = 1;
        this.tx = 0;
        this.ty = 0;
        this.last = 0;
    }

    /**
     * Fait glisser la caméra vers le cadrage voulu
     * @param {{left: number, right: number, top: number, bottom: number}|null} focus : Zone du monde à cadrer (null = vue normale)
     * @param {{left: number, right: number, top: number, bottom: number}} view : Zone de l'écran disponible (hors HUD)
     * @param {number} now : Temps courant (ms)
     */
    update(focus, view, now) {
        let target = { scale: 1, tx: 0, ty: 0 };
        if (focus) {
            const w = (focus.right - focus.left) * (1 + CAMERA.PAD * 2);
            const h = (focus.bottom - focus.top) * (1 + CAMERA.PAD * 2);
            const scale = Math.max(1, Math.min(CAMERA.MAX_SCALE, (view.right - view.left) / w, (view.bottom - view.top) / h));
            target = {
                scale,
                tx: (view.left + view.right) / 2 - (focus.left + focus.right) / 2 * scale,
                ty: (view.top + view.bottom) / 2 - (focus.top + focus.bottom) / 2 * scale
            };
        }
        const dt = this.last ? Math.min(100, now - this.last) : 0;
        this.last = now;
        const k = 1 - Math.exp(-dt / CAMERA.EASE_MS);
        for (const key of ["scale", "tx", "ty"]) {
            const gap = target[key] - this[key];
            // Arrivée exacte : sans cela, le zoom reste à 1,0000000001 et les images ne sont plus nettes
            this[key] = Math.abs(gap) < (key === "scale" ? 0.0005 : 0.05) ? target[key] : this[key] + gap * k;
        }
    }

    /**
     * Applique la caméra au contexte (à appeler après un setTransform de base)
     * @param {CanvasRenderingContext2D} ctx : Contexte graphique
     * @param {number} dpr : Densité de pixels
     */
    apply(ctx, dpr) {
        ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * this.tx, dpr * this.ty);
    }

    /**
     * Convertit un point écran (clic) en point du monde
     * @param {number} x : X écran
     * @param {number} y : Y écran
     * @return {{x: number, y: number}} Point du monde
     */
    toWorld(x, y) {
        return { x: (x - this.tx) / this.scale, y: (y - this.ty) / this.scale };
    }
}
