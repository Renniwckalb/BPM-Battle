import GameEngine from './core/engine.js';
import { setupControls } from './systems/input.js';
import { setupMenu } from './ui/menu.js';
import { loadSprites } from './render/sprites.js';
import { setupUpdates } from './ui/updater.js';

// Initialisation
const engine = new GameEngine();
setupControls(engine);
setupMenu(engine);
setupUpdates(engine);
loadSprites();   // En arrière-plan : le dessin vectoriel sert en attendant

// Outil de test : avec ?debug dans l'URL, le moteur est accessible depuis la console (window.engine).
// Ex : engine.p2.hp = 0 pour atteindre l'écran de fin. Sans le paramètre, rien n'est exposé.
if (new URLSearchParams(location.search).has("debug")) window.engine = engine;
