// --- COMPARATIF DE PERFORMANCES : code modifié face au dernier commit ---
// npm run perf [-- <commit>]   (environ une minute ; ne rien lancer de lourd en même temps)
// Les deux versions passent en alternance, chacune dans un navigateur neuf. On compare les médianes : une différence
// plus petite que l'écart [min-max] n'est que du bruit.
import { execFileSync, execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';
import os from 'node:os';
import path from 'node:path';
import { openPage, sleep } from './browser.mjs';

const ROUNDS = 3;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wav": "audio/wav", ".webp": "image/webp", ".png": "image/png", ".json": "application/json" };
const root = path.resolve(import.meta.dirname, "../..");
const commit = process.argv[2] || "HEAD";

/** Certificat provisoire pour le serveur local (openssl est fourni avec Git) */
function createCertificate(folder) {
    const bundled = path.resolve(execSync("git --exec-path").toString().trim(), "../../bin/openssl.exe");
    const openssl = fs.existsSync(bundled) ? bundled : "openssl";
    execFileSync(openssl, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "key.pem", "-out", "cert.pem", "-days", "2", "-subj", "/CN=localhost"],
        { cwd: folder, stdio: "ignore" });
    return { key: fs.readFileSync(path.join(folder, "key.pem")), cert: fs.readFileSync(path.join(folder, "cert.pem")) };
}

/**
 * Serveur local qui, comme GitHub Pages, ne renvoie pas un fichier inchangé (ETag) et compte ce qu'il envoie
 * @param {string} folder : Version du jeu à servir
 * @param {boolean} secure : HTTP/2 comme en ligne (pour les durées). Faux = HTTP simple (pour les octets) :
 *        le navigateur ne met rien en cache avec un certificat provisoire
 */
async function serve(folder, secure) {
    const stats = { bytes: 0, version: null };
    const answer = (request, response) => {
        const url = decodeURIComponent(request.url.split("?")[0]);
        const file = path.join(folder, url === "/" ? "index.html" : url);
        if (!file.startsWith(folder) || !fs.existsSync(file)) { response.writeHead(404); response.end(); return; }
        const data = stats.version && url === "/version.js" ? Buffer.from(`const GAME_VERSION = "${stats.version}";`) : fs.readFileSync(file);
        const etag = `"${crypto.createHash("md5").update(data).digest("hex")}"`;
        const headers = { etag, "cache-control": "max-age=600", "content-type": TYPES[path.extname(file)] || "application/octet-stream" };
        const known = request.headers["if-none-match"] === etag;
        if (!known) stats.bytes += data.length;
        response.writeHead(known ? 304 : 200, headers);
        response.end(known ? undefined : data);
    };
    const server = secure ? http2.createSecureServer({ ...certificate, allowHTTP1: true }, answer) : http.createServer(answer);
    await new Promise(resolve => server.listen(0, "localhost", resolve));
    return { stats, url: `http${secure ? "s" : ""}://localhost:${server.address().port}/?debug`, close: () => server.close() };
}

/** Exécuté dans la page : temps en ms de la première image, d'une image en combat BPM et des actions courantes */
async function measureInPage() {
    const { engine } = window, { renderer } = engine;
    window.requestAnimationFrame = () => 0;   // C'est ce test qui dessine les images
    const { updateConfig } = await import("/js/core/config.js");
    const { GamePresets } = await import("/js/data/presets.js");
    const flush = () => renderer.ctx.getImageData(0, 0, 1, 1);   // Attend la fin du dessin
    const time = (count, run) => {
        const start = performance.now();
        for (let i = 0; i < count; i++) run();
        flush();
        return (performance.now() - start) / count;
    };
    // Une image recouverte par la suivante peut ne jamais être dessinée : on attend la fin de chacune
    const drawFrame = () => { renderer.gameLoop(); flush(); };
    engine.audio.init();
    document.getElementById("main-menu").hidden = true;
    engine.startGame("ai", "p1");
    const results = { "1re image (ms)": time(1, renderer.gameLoop) };
    updateConfig({ ...GamePresets.bpmTutoriel, BPM_QUEUE_DETAILED: true });
    engine.resetGame();
    engine.startGame("ai", "p1");
    engine.clock.stop();
    engine.p1ActionQueue.fill({ type: "attaque_ultime", ids: ["col", "row"], col: 1, row: 1 });
    engine.setAction("attaque_ultime");
    time(5, drawFrame);
    results["image en combat (ms)"] = time(30, drawFrame);
    results["choix d'action (µs)"] = time(2000, () => { engine.setAction("mouvement"); engine.setAction("attaque_ultime"); }) * 1000;
    return results;
}

/** Une série de mesures dans un navigateur neuf */
async function measure(folder) {
    const server = await serve(folder, true), page = await openPage();
    try {
        // Réseau mobile simulé, sans les services extérieurs (polices, PeerJS)
        await page.send("Network.setBlockedURLs", { urls: ["*googleapis*", "*gstatic*", "*unpkg*"] });
        await page.send("Network.emulateNetworkConditions", { offline: false, latency: 100, downloadThroughput: 1.25e6, uploadThroughput: 5e5 });
        await page.send("Page.navigate", { url: server.url });
        await page.until("window.engine && performance.getEntriesByType('resource').some(r => r.name.includes('sprites.webp') && r.responseEnd)");
        const loaded = await page.evaluate("Math.max(...performance.getEntriesByType('resource').filter(r => r.name.includes('/js/')).map(r => r.responseEnd))");
        await sleep(1000);
        return { "chargement (ms)": loaded, ...await page.evaluate(`(${measureInPage})()`) };
    } finally {
        await page.close();
        server.close();
    }
}

/** Ko téléchargés à la première visite, puis pour une mise à jour où seul version.js change */
async function measureDownloads(folder) {
    const server = await serve(folder, false), page = await openPage();
    try {
        await page.send("Page.navigate", { url: server.url });
        await page.until("window.engine && navigator.serviceWorker.controller");
        await sleep(500);
        const first = server.stats.bytes / 1024;
        server.stats.bytes = 0;
        server.stats.version = "v9.9.9";
        await page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true)");
        await page.until("caches.has('bpm-battle-v9.9.9')");
        await sleep(2000);
        return { "1re visite (Ko)": first, "mise à jour (Ko)": server.stats.bytes / 1024 };
    } finally {
        await page.close();
        server.close();
    }
}

const before = fs.mkdtempSync(path.join(os.tmpdir(), "bpm-before-"));
let certificate = null;
try {
    certificate = createCertificate(before);
    execSync(`git archive --format=tar -o "${path.join(before, "game.tar")}" ${commit}`, { cwd: root });
    execSync("tar -xf game.tar", { cwd: before });

    const versions = [["avant", before], ["après", root]];
    const results = { avant: {}, après: {} };
    const store = (name, values) => Object.entries(values).forEach(([key, value]) => (results[name][key] ??= []).push(value));
    for (let round = 0; round < ROUNDS; round++) {
        for (const [name, folder] of round % 2 ? [...versions].reverse() : versions) store(name, await measure(folder));
    }
    // Des octets, pas des durées : les deux versions peuvent passer en même temps
    await Promise.all(versions.map(async ([name, folder]) => store(name, await measureDownloads(folder))));

    const median = values => [...values].sort((a, b) => a - b)[values.length >> 1];
    const digits = value => value.toFixed(value < 100 ? 1 : 0);
    const show = values => digits(median(values)) + (values.length > 1 ? ` [${digits(Math.min(...values))}-${digits(Math.max(...values))}]` : "");
    console.log(`\n${"".padEnd(24)}${`avant (${commit})`.padEnd(24)}${"après".padEnd(24)}écart`);
    for (const [key, values] of Object.entries(results.avant)) {
        const now = results.après[key], change = (median(now) / Math.max(0.01, median(values)) - 1) * 100;
        const noise = values.length > 1 && Math.min(...now) <= Math.max(...values) && Math.min(...values) <= Math.max(...now);
        console.log(`${key.padEnd(24)}${show(values).padEnd(24)}${show(now).padEnd(24)}${change > 0 ? "+" : ""}${change.toFixed(0)} %${noise ? "  (bruit possible)" : ""}`);
    }
} finally {
    fs.rmSync(before, { recursive: true, force: true });
}
process.exit(0);
