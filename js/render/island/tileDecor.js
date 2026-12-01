// --- DÉCORS DES FACES SUPÉRIEURES ---
// Chaque décor reçoit la face (coins du losange), la taille de case, un aléatoire
// déterministe propre à la case et les couleurs du type. Pour ajouter un décor :
// une entrée dans TileDecors, puis la référencer dans TileTypes (tileTypes.js).

/**
 * Point de la face à partir de coordonnées locales (s le long des colonnes, t le long des lignes)
 * @param {Object} q : Coins du losange (back, right, front, left)
 * @param {number} s : Position locale en colonne (0..1)
 * @param {number} t : Position locale en ligne (0..1)
 * @return {{x: number, y: number}} Point écran
 */
export function facePoint(q, s, t) {
    return {
        x: q.back.x + s * (q.right.x - q.back.x) + t * (q.left.x - q.back.x),
        y: q.back.y + s * (q.right.y - q.back.y) + t * (q.left.y - q.back.y)
    };
}

/**
 * Petites touffes d'herbe en forme de "v"
 */
function drawTufts(ctx, q, cs, rand, color, count) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, cs * 0.018);
    ctx.lineCap = "round";
    const h = cs * 0.05;
    for (let i = 0; i < count; i++) {
        const p = facePoint(q, 0.15 + rand() * 0.7, 0.15 + rand() * 0.7);
        ctx.beginPath();
        ctx.moveTo(p.x - h * 0.6, p.y - h);
        ctx.lineTo(p.x, p.y);
        ctx.lineTo(p.x + h * 0.6, p.y - h);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x, p.y - h * 1.2);
        ctx.stroke();
    }
}

export const TileDecors = {
    grass(ctx, q, cs, rand, colors) {
        drawTufts(ctx, q, cs, rand, colors.dark, 2 + Math.floor(rand() * 3));
    },

    flowers(ctx, q, cs, rand, colors) {
        drawTufts(ctx, q, cs, rand, colors.dark, 2);
        const petals = ["#F3E5C2", "#EAE178", "#E3A9AC"];
        const r = Math.max(1.2, cs * 0.022);
        for (let i = 0; i < 3; i++) {
            const p = facePoint(q, 0.2 + rand() * 0.6, 0.2 + rand() * 0.6);
            ctx.fillStyle = petals[i % petals.length];
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
        }
    },

    stone(ctx, q, cs, rand, colors) {
        ctx.strokeStyle = colors.dark;
        ctx.lineWidth = Math.max(1, cs * 0.016);
        ctx.beginPath();
        const a = facePoint(q, 0.5, 0.05), b = facePoint(q, 0.5, 0.5), c = facePoint(q, 0.95, 0.5);
        const d = facePoint(q, 0.05, 0.5), e = facePoint(q, 0.5, 0.95);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y);
        ctx.moveTo(d.x, d.y); ctx.lineTo(b.x, b.y); ctx.lineTo(e.x, e.y);
        ctx.stroke();
        if (rand() > 0.5) drawTufts(ctx, q, cs, rand, "#8FB34A", 1);
    },

    planks(ctx, q, cs, rand, colors) {
        ctx.strokeStyle = colors.dark;
        ctx.lineWidth = Math.max(1, cs * 0.016);
        ctx.beginPath();
        for (const t of [0.33, 0.66]) {
            const a = facePoint(q, 0.04, t), b = facePoint(q, 0.96, t);
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        ctx.fillStyle = colors.dark;
        const r = Math.max(1, cs * 0.014);
        for (const t of [0.16, 0.5, 0.83]) {
            for (const s of [0.12, 0.88]) {
                const p = facePoint(q, s, t);
                ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
            }
        }
    }
};
