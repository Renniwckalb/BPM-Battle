importScripts('./version.js');

const CACHE_NAME = 'bpm-battle-' + GAME_VERSION;

// Fichiers mis en cache pour le jeu hors ligne (à compléter quand on ajoute un fichier)
const FILES_TO_CACHE = [
    './',
    './index.html',
    './manifest.json',
    './version.js',
    './css/base.css',
    './css/menus.css',
    './css/personalization.css',
    './css/screens.css',
    './css/game.css',
    './assets/icon.png',
    './assets/sprites.webp',

    // Sons
    './assets/sounds/back.wav',
    './assets/sounds/boom.wav',
    './assets/sounds/charge.wav',
    './assets/sounds/death.wav',
    './assets/sounds/parry.wav',
    './assets/sounds/draw.wav',
    './assets/sounds/hurt.wav',
    './assets/sounds/lose.wav',
    './assets/sounds/move.wav',
    './assets/sounds/select.wav',
    './assets/sounds/special.wav',
    './assets/sounds/strike.wav',
    './assets/sounds/success.wav',
    './assets/sounds/tic.wav',
    './assets/sounds/ultimate.wav',
    './assets/sounds/whoosh.wav',
    './assets/sounds/win.wav',

    // Point d'entrée
    './js/main.js',

    // Moteur et configuration
    './js/core/cellMap.js',
    './js/core/config.js',
    './js/core/effectSettings.js',
    './js/core/engine.js',
    './js/core/hearts.js',
    './js/core/inputDevice.js',
    './js/core/keybinds.js',
    './js/core/profile.js',
    './js/core/rechargeHint.js',
    './js/core/parryHint.js',
    './js/core/tempo.js',
    './js/core/tutorialProgress.js',

    // Données (règles, cartes, attaques, cases)
    './js/data/attacks.js',
    './js/data/lang/en.js',
    './js/data/lang/fr.js',
    './js/data/lang/zh.js',
    './js/data/lessons.js',
    './js/data/maps.js',
    './js/data/presets.js',
    './js/data/tileTypes.js',

    // Logique de jeu
    './js/gameplay/accuracy.js',
    './js/gameplay/combat.js',
    './js/gameplay/parry.js',
    './js/gameplay/rules.js',
    './js/gameplay/tutorial.js',

    // Entités
    './js/entities/grid.js',
    './js/entities/player.js',
    './js/entities/tile.js',

    // Services (entrées, réseau, audio)
    './js/systems/audio.js',
    './js/systems/bpmClock.js',
    './js/systems/connectionMonitor.js',
    './js/systems/input.js',
    './js/systems/network.js',
    './js/systems/relay.js',
    './js/systems/turnSync.js',

    // Rendu canvas
    './js/render/background.js',
    './js/render/camera.js',
    './js/render/character/accessories.js',
    './js/render/character/cheeks.js',
    './js/render/character/faces.js',
    './js/render/character/feet.js',
    './js/render/character/index.js',
    './js/render/character/shapes.js',
    './js/render/character/sprites.js',
    './js/render/color.js',
    './js/render/easing.js',
    './js/render/effects.js',
    './js/render/guard.js',
    './js/render/hudSpace.js',
    './js/render/island/ambiance.js',
    './js/render/island/colors.js',
    './js/render/island/geometry.js',
    './js/render/island/index.js',
    './js/render/island/tileDecor.js',
    './js/render/island/tileFaces.js',
    './js/render/island/tileSprites.js',
    './js/render/island/tileState.js',
    './js/render/layout.js',
    './js/render/metronome.js',
    './js/render/projection.js',
    './js/render/queue.js',
    './js/render/renderer.js',
    './js/render/spriteAtlas.js',
    './js/render/sprites.js',
    './js/render/tutorialOverlay.js',

    // Interface
    './js/ui/appearanceEditor.js',
    './js/ui/attackTester.js',
    './js/ui/dom.js',
    './js/ui/effectsPanel.js',
    './js/ui/fullscreen.js',
    './js/ui/hud.js',
    './js/ui/lang.js',
    './js/ui/langMenu.js',
    './js/ui/mapPicker.js',
    './js/ui/menu.js',
    './js/ui/multiplayerMenu.js',
    './js/ui/optionsMenu.js',
    './js/ui/personalization.js',
    './js/ui/rulesSettings.js',
    './js/ui/rulesSummary.js',
    './js/ui/screens.js',
    './js/ui/tabs.js',
    './js/ui/toast.js',
    './js/ui/tutorialBox.js',
    './js/ui/tutorialMenu.js',
    './js/ui/ui.js',
    './js/ui/updater.js',

    // Librairies externes
    'https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js'
];

// INSTALLATION
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        // cache: 'no-cache' : chaque fichier est vérifié auprès du serveur (jamais de copie périmée), mais seuls ceux qui
        // ont changé sont téléchargés de nouveau
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(FILES_TO_CACHE.map((url) => new Request(url, { cache: 'no-cache' })));
        })
    );
});

// ACTIVATION
self.addEventListener('activate', (event) => {
    event.waitUntil(clients.claim());
    event.waitUntil(
        caches.keys().then((listeDesCaches) => {
            return Promise.all(
                listeDesCaches.map((nomDuCache) => {
                    if (nomDuCache !== CACHE_NAME) {
                        return caches.delete(nomDuCache);
                    }
                })
            );
        })
    );
});

// LECTURE : réseau d'abord (toujours la dernière version en ligne), cache en secours (hors ligne)
self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET' || !request.url.startsWith('http')) return;
    const sameOrigin = new URL(request.url).origin === self.location.origin;

    event.respondWith(
        // Fichiers du jeu : revalidés auprès du serveur (réponse 304 légère s'ils n'ont pas changé)
        fetch(request, sameOrigin ? { cache: 'no-cache' } : undefined)
            .then((response) => {
                if (sameOrigin && response.ok) {
                    const copy = response.clone();
                    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
                }
                return response;
            })
            .catch(() => caches.match(request, { ignoreSearch: true }))
    );
});