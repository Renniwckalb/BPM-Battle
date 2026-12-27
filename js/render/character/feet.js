// --- MODULE "PIEDS" DU PERSONNAGE ---
// Chaque entrée est une fonction draw(ctx, g, s), le dessin de secours sans sprites :
//  - g : géométrie du corps { cx, cy, rx, ry }
//  - s : état { ink, line, fill } (couleur du trait, épaisseur, couleur du corps)
// Pour ajouter des pieds : une entrée dans Feet et son sprite feet_<nom> dans tools/sprites/render.py.

export const Feet = {
    round(ctx, g, s) {
        [-1, 1].forEach(side => {
            ctx.beginPath();
            ctx.ellipse(g.cx + side * g.rx * 0.4, g.cy + g.ry * 0.95, g.rx * 0.22, g.ry * 0.13, 0, 0, Math.PI * 2);
            ctx.fillStyle = s.fill;
            ctx.fill();
            ctx.strokeStyle = s.ink;
            ctx.lineWidth = s.line;
            ctx.stroke();
        });
    },

    none() {}
};
