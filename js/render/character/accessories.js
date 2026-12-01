// --- MODULE "ACCESSOIRE" DU PERSONNAGE ---
// Chaque accessoire est une fonction draw(ctx, a, s) :
//  - a : points d'accroche fournis par la forme (top = haut de la tête, side = côté de la tête)
//  - s : état { ink, line, size, t } (couleur du trait, épaisseur, taille du corps, temps)
// Pour ajouter un accessoire : une entrée dans Accessories.

function outlined(ctx, s, fill) {
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = s.ink;
    ctx.lineWidth = s.line;
    ctx.lineJoin = "round";
    ctx.stroke();
}

export const Accessories = {
    none() {},

    sprout(ctx, a, s) {
        const { x, y } = a.top;
        const k = s.size;
        const sway = Math.sin(s.t / 500) * 0.12;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(sway);
        ctx.strokeStyle = s.ink;
        ctx.lineWidth = s.line;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -k * 0.32); ctx.stroke();
        [-1, 1].forEach(side => {
            ctx.beginPath();
            ctx.ellipse(side * k * 0.17, -k * 0.36, k * 0.17, k * 0.09, side * -0.5, 0, Math.PI * 2);
            outlined(ctx, s, side < 0 ? "#A4C263" : "#C0D470");
        });
        ctx.restore();
    },

    crown(ctx, a, s) {
        const { x, y } = a.top;
        const w = s.size * 0.32, h = s.size * 0.24;
        const base = y + h * 0.15;
        ctx.beginPath();
        ctx.moveTo(x - w, base);
        ctx.lineTo(x - w, base - h * 0.75);
        ctx.lineTo(x - w * 0.5, base - h * 0.35);
        ctx.lineTo(x, base - h);
        ctx.lineTo(x + w * 0.5, base - h * 0.35);
        ctx.lineTo(x + w, base - h * 0.75);
        ctx.lineTo(x + w, base);
        ctx.closePath();
        outlined(ctx, s, "#EAE178");
        ctx.fillStyle = "#CB878C";
        ctx.beginPath(); ctx.arc(x, base - h * 0.3, s.size * 0.04, 0, Math.PI * 2); ctx.fill();
    },

    bow(ctx, a, s) {
        const { x, y } = a.side;
        const k = s.size * 0.15;
        [-1, 1].forEach(side => {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + side * k * 1.6, y - k * 1.2, x + side * k * 1.5, y + k * 0.2);
            ctx.quadraticCurveTo(x + side * k * 1.2, y + k * 1.1, x, y);
            outlined(ctx, s, "#CB878C");
        });
        ctx.beginPath();
        ctx.arc(x, y, k * 0.42, 0, Math.PI * 2);
        outlined(ctx, s, "#E3A9AC");
    },

    horns(ctx, a, s) {
        const { x, y } = a.top;
        const k = s.size;
        [-1, 1].forEach(side => {
            const bx = x + side * k * 0.2;
            ctx.beginPath();
            ctx.moveTo(bx - side * k * 0.08, y + k * 0.05);
            ctx.quadraticCurveTo(bx + side * k * 0.02, y - k * 0.2, bx + side * k * 0.16, y - k * 0.26);
            ctx.quadraticCurveTo(bx + side * k * 0.06, y - k * 0.06, bx + side * k * 0.08, y + k * 0.06);
            ctx.closePath();
            outlined(ctx, s, "#F3E5C2");
        });
    },

    cap(ctx, a, s) {
        const { x, y } = a.top;
        const w = s.size * 0.36, h = s.size * 0.22;
        ctx.beginPath();
        ctx.moveTo(x - w, y + h * 0.35);
        ctx.quadraticCurveTo(x - w, y - h, x, y - h);
        ctx.quadraticCurveTo(x + w, y - h, x + w, y + h * 0.35);
        ctx.closePath();
        outlined(ctx, s, "#7FA8D6");
        ctx.beginPath();
        ctx.ellipse(x + w * 0.85, y + h * 0.35, w * 0.55, h * 0.18, 0, 0, Math.PI * 2);
        outlined(ctx, s, "#5F87B8");
    }
};
