import { Game } from "./engine/Game.js";

const game = new Game();
window.tellura = game; // acceso desde la consola para depurar
game.boot();
