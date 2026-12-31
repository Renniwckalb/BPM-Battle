// Pilote un navigateur sans fenêtre (Chromium, Brave, Edge...) par le protocole DevTools, sans dépendance npm.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Navigateur à utiliser : variable BROWSER, sinon Chromium de Playwright, sinon un navigateur installé */
function findBrowser() {
    const { BROWSER, LOCALAPPDATA = "", PROGRAMFILES = "" } = process.env;
    const playwright = path.join(LOCALAPPDATA, "ms-playwright");
    const chromiums = fs.existsSync(playwright)
        ? fs.readdirSync(playwright).filter(d => /^chromium-\d+$/.test(d)).map(d => path.join(playwright, d, "chrome-win64", "chrome.exe")) : [];
    const found = [BROWSER, ...chromiums,
        path.join(PROGRAMFILES, "Google/Chrome/Application/chrome.exe"),
        path.join(PROGRAMFILES, "BraveSoftware/Brave-Browser/Application/brave.exe"),
        path.join(PROGRAMFILES, "../Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
    ].find(file => file && fs.existsSync(file));
    if (!found) throw new Error("Aucun navigateur trouvé : donner son chemin dans la variable BROWSER.");
    return found;
}

/**
 * Ouvre une page dans un navigateur neuf (profil temporaire, supprimé par close)
 * @return {Promise<{send: Function, evaluate: Function, close: Function}>} Page
 */
export async function openPage({ width = 390, height = 844, density = 2 } = {}) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bpm-perf-"));
    const child = spawn(findBrowser(), ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--mute-audio", "--ignore-certificate-errors",
        `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    await sleep(200);
    const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();

    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(resolve => { socket.onopen = resolve; });
    const pending = new Map();
    let lastId = 0;
    socket.onmessage = event => {
        const { id, result, error } = JSON.parse(event.data);
        if (!id) return;
        const { resolve, reject } = pending.get(id);
        pending.delete(id);
        if (error) reject(new Error(error.message));
        else resolve(result);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        pending.set(++lastId, { resolve, reject });
        socket.send(JSON.stringify({ id: lastId, method, params }));
    });
    await send("Page.enable");
    await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: density, mobile: true });

    return {
        send,
        async evaluate(expression) {
            const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
            if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
            return result.value;
        },
        /** Attend qu'une expression soit vraie */
        async until(expression, tries = 150) {
            for (let i = 0; i < tries; i++) {
                if (await this.evaluate(`!!(${expression})`).catch(() => false)) return;
                await sleep(100);
            }
            throw new Error(`Jamais vrai : ${expression}`);
        },
        async close() {
            child.kill();
            await sleep(500);
            try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* encore utilisé : le système le nettoiera */ }
        }
    };
}
