// Point d'entrée : assemble le moteur, l'interface et la boucle d'animation.

import './style.css';
import { AudioSys } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { Game } from './game/game';
import { UI } from './ui/ui';

const app = document.getElementById('app')!;
const ui = new UI(app);
const canvas = app.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new AudioSys();
const game = new Game(renderer, input, audio, ui);
ui.bind(game, input, audio);
ui.showTitle(game.best);

// Les chiffres de dégâts sont dessinés sur le canvas : on précharge la police.
void document.fonts?.load('20px "Jersey 25"');
void document.fonts?.load('20px "DotGothic16"', '死');

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'play') game.togglePause();
});

// Accès console pour le débogage et les tests automatisés.
(window as unknown as { __cayenne: Game }).__cayenne = game;
