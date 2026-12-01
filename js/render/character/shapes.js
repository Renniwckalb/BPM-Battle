// --- MODULE "FORME" DU PERSONNAGE ---
// Chaque forme fournit :
//  - path(ctx, g)  : trace le contour du corps (g = { cx, cy, rx, ry } : centre et rayons)
//  - anchors(g)    : points d'accroche pour les autres modules (visage, accessoire)
// Pour ajouter une forme : une entrée dans BodyShapes.

/** Points d'accroche par défaut (corps centré, tête = haut du corps) */
function defaultAnchors(g) {
    return {
        eyeY: g.cy - g.ry * 0.08,
        eyeDx: g.rx * 0.36,
        eyeSize: Math.min(g.rx, g.ry),
        mouthY: g.cy + g.ry * 0.22,
        cheekDx: g.rx * 0.62,
        top: { x: g.cx, y: g.cy - g.ry },
        side: { x: g.cx + g.rx * 0.78, y: g.cy - g.ry * 0.62 }
    };
}

export const BodyShapes = {
    slime: {
        path(ctx, { cx, cy, rx, ry }) {
            ctx.beginPath();
            ctx.moveTo(cx - rx, cy + ry * 0.72);
            ctx.bezierCurveTo(cx - rx * 1.06, cy - ry * 0.55, cx - rx * 0.5, cy - ry, cx, cy - ry);
            ctx.bezierCurveTo(cx + rx * 0.5, cy - ry, cx + rx * 1.06, cy - ry * 0.55, cx + rx, cy + ry * 0.72);
            ctx.quadraticCurveTo(cx, cy + ry * 1.12, cx - rx, cy + ry * 0.72);
            ctx.closePath();
        },
        anchors: g => ({ ...defaultAnchors(g), eyeY: g.cy + g.ry * 0.02, mouthY: g.cy + g.ry * 0.32 })
    },

    round: {
        path(ctx, { cx, cy, rx, ry }) {
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        },
        anchors: defaultAnchors
    },

    block: {
        path(ctx, { cx, cy, rx, ry }) {
            ctx.beginPath();
            ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.38);
        },
        anchors: g => ({ ...defaultAnchors(g), side: { x: g.cx + g.rx * 0.85, y: g.cy - g.ry * 0.85 } })
    },

    ghost: {
        path(ctx, { cx, cy, rx, ry }) {
            const bottom = cy + ry;
            ctx.beginPath();
            ctx.moveTo(cx - rx, bottom);
            ctx.lineTo(cx - rx, cy - ry * 0.1);
            ctx.bezierCurveTo(cx - rx, cy - ry * 1.15, cx + rx, cy - ry * 1.15, cx + rx, cy - ry * 0.1);
            ctx.lineTo(cx + rx, bottom);
            // Bas ondulé (3 vagues)
            const w = (rx * 2) / 3;
            for (let i = 0; i < 3; i++) {
                const x0 = cx + rx - i * w;
                ctx.quadraticCurveTo(x0 - w / 2, bottom - ry * 0.32, x0 - w, bottom);
            }
            ctx.closePath();
        },
        anchors: g => ({ ...defaultAnchors(g), eyeY: g.cy - g.ry * 0.22, mouthY: g.cy + g.ry * 0.08, top: { x: g.cx, y: g.cy - g.ry * 0.86 } })
    },

    cat: {
        path(ctx, { cx, cy, rx, ry }) {
            ctx.beginPath();
            ctx.moveTo(cx - rx, cy + ry * 0.2);
            ctx.lineTo(cx - rx * 0.92, cy - ry * 1.28);   // Oreille gauche
            ctx.lineTo(cx - rx * 0.36, cy - ry * 0.86);
            ctx.quadraticCurveTo(cx, cy - ry * 1.0, cx + rx * 0.36, cy - ry * 0.86);
            ctx.lineTo(cx + rx * 0.92, cy - ry * 1.28);   // Oreille droite
            ctx.lineTo(cx + rx, cy + ry * 0.2);
            ctx.bezierCurveTo(cx + rx, cy + ry * 1.12, cx - rx, cy + ry * 1.12, cx - rx, cy + ry * 0.2);
            ctx.closePath();
        },
        anchors: g => ({ ...defaultAnchors(g), top: { x: g.cx, y: g.cy - g.ry * 0.94 }, side: { x: g.cx + g.rx * 0.64, y: g.cy - g.ry * 1.0 } })
    }
};
