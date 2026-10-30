importScripts('./version.js');

const CACHE_NAME = 'bpm-battle-' + GAME_VERSION;

// Liste de tous les fichiers de ton jeu
const FILES_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './manifest.json',
    './version.js',
    
    './js/game.js',
    
    // Core
    './js/core/config.js',
    './js/core/engine.js',
    './js/core/attack.js',
    './js/core/rules.js',
    './js/core/preset.js',
    './js/core/renderer.js',
    
    // Entities
    './js/entities/grid.js',
    './js/entities/player.js',
    './js/entities/tile.js',
    
    // Systems
    './js/systems/combat.js',
    './js/systems/input.js',
    './js/systems/network.js',
    './js/systems/tutorial.js',
    './js/systems/audio.js',
    
    // UI
    './js/ui/ui.js',
    './js/ui/menu.js',
    './js/ui/lang.js',

    // Librairies externes
    'https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js'
];

// INSTALLATION
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(FILES_TO_CACHE);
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

// LECTURE
self.addEventListener('fetch', (event) => {
    if (!event.request.url.startsWith('http')) return;
    event.respondWith(
        caches.match(event.request).then((response) => {
            return response || fetch(event.request);
        })
    );
});