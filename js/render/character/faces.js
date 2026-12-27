// --- MODULE "VISAGE" DU PERSONNAGE ---
// Chaque visage est une fonction draw(ctx, a, s) :
//  - a : points d'accroche fournis par la forme (eyeY, eyeDx, eyeSize, mouthY, cheekDx, ...)
//  - s : état { cx, ink, blink, line, cheeks } (centre horizontal, couleur du trait, clignement, épaisseur, côtés des joues)
// Pour ajouter un visage : une entrée dans Faces.

const CHEEK = "rgba(203, 135, 140, 0.6)";

function eyes(ctx, a, s, rx, ry) {
    ctx.fillStyle = s.ink;
    [-1, 1].forEach(side => {
        ctx.beginPath();
        if (s.blink) ctx.rect(s.cx + side * a.eyeDx - rx, a.eyeY - s.line / 2, rx * 2, s.line);
        else ctx.ellipse(s.cx + side * a.eyeDx, a.eyeY, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    });
}

function cheeks(ctx, a, s) {
    ctx.fillStyle = CHEEK;
    s.cheeks.forEach(side => {
        ctx.beginPath();
        ctx.ellipse(s.cx + side * a.cheekDx, a.mouthY - a.eyeSize * 0.04, a.eyeSize * 0.13, a.eyeSize * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
    });
}

function smile(ctx, a, s, width) {
    ctx.strokeStyle = s.ink;
    ctx.lineWidth = s.line;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(s.cx, a.mouthY - width * 0.6, width, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
}

export const Faces = {
    happy(ctx, a, s) {
        eyes(ctx, a, s, a.eyeSize * 0.09, a.eyeSize * 0.15);
        cheeks(ctx, a, s);
        smile(ctx, a, s, a.eyeSize * 0.12);
    },

    shiny(ctx, a, s) {
        const r = a.eyeSize * 0.15;
        eyes(ctx, a, s, r, r * 1.15);
        if (!s.blink) {
            ctx.fillStyle = "#FFFFFF";
            [-1, 1].forEach(side => {
                ctx.beginPath();
                ctx.arc(s.cx + side * a.eyeDx - r * 0.35, a.eyeY - r * 0.4, r * 0.38, 0, Math.PI * 2);
                ctx.fill();
            });
        }
        cheeks(ctx, a, s);
        // Petite bouche en "w"
        const w = a.eyeSize * 0.07;
        ctx.strokeStyle = s.ink;
        ctx.lineWidth = s.line;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(s.cx - w, a.mouthY, w, 0, Math.PI);
        ctx.arc(s.cx + w, a.mouthY, w, 0, Math.PI);
        ctx.stroke();
    },

    sleepy(ctx, a, s) {
        ctx.strokeStyle = s.ink;
        ctx.lineWidth = s.line;
        ctx.lineCap = "round";
        const r = a.eyeSize * 0.11;
        [-1, 1].forEach(side => {
            ctx.beginPath();
            ctx.arc(s.cx + side * a.eyeDx, a.eyeY - r * 0.4, r, Math.PI * 0.15, Math.PI * 0.85);
            ctx.stroke();
        });
        cheeks(ctx, a, s);
        ctx.fillStyle = s.ink;
        ctx.beginPath();
        ctx.ellipse(s.cx, a.mouthY, a.eyeSize * 0.05, a.eyeSize * 0.065, 0, 0, Math.PI * 2);
        ctx.fill();
    },

    angry(ctx, a, s) {
        eyes(ctx, a, s, a.eyeSize * 0.09, a.eyeSize * 0.12);
        cheeks(ctx, a, s);
        ctx.strokeStyle = s.ink;
        ctx.lineWidth = s.line * 1.2;
        ctx.lineCap = "round";
        const bw = a.eyeSize * 0.14, by = a.eyeY - a.eyeSize * 0.22;
        ctx.beginPath();
        ctx.moveTo(s.cx - a.eyeDx - bw, by - bw * 0.45); ctx.lineTo(s.cx - a.eyeDx + bw, by + bw * 0.25);
        ctx.moveTo(s.cx + a.eyeDx + bw, by - bw * 0.45); ctx.lineTo(s.cx + a.eyeDx - bw, by + bw * 0.25);
        ctx.stroke();
        ctx.lineWidth = s.line;
        ctx.beginPath();
        ctx.moveTo(s.cx - a.eyeSize * 0.09, a.mouthY + a.eyeSize * 0.02);
        ctx.lineTo(s.cx + a.eyeSize * 0.09, a.mouthY - a.eyeSize * 0.01);
        ctx.stroke();
    },

    cyclops(ctx, a, s) {
        const r = a.eyeSize * 0.24;
        cheeks(ctx, a, s);
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.ellipse(s.cx, a.eyeY, r, s.blink ? s.line : r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = s.ink;
        ctx.lineWidth = s.line;
        ctx.stroke();
        if (!s.blink) {
            ctx.fillStyle = s.ink;
            ctx.beginPath();
            ctx.arc(s.cx + r * 0.12, a.eyeY + r * 0.1, r * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.arc(s.cx - r * 0.08, a.eyeY - r * 0.12, r * 0.16, 0, Math.PI * 2);
            ctx.fill();
        }
        smile(ctx, { ...a, mouthY: a.mouthY + a.eyeSize * 0.08 }, s, a.eyeSize * 0.1);
    }
};
