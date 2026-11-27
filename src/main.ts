// Point d'entrée : assemble le moteur, l'interface et la boucle d'animation.

import './style.css';
import { portrait } from './game/portrait';
import { Assets } from './core/assets';
import { AudioSys } from './core/audio';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { Game } from './game/game';
import { UI } from './ui/ui';

async function boot(): Promise<Game> {
  const app = document.getElementById('app')!;
  const assets = await Assets.load();
  const ui = new UI(app);
  const canvas = app.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = new Renderer(canvas);
  const input = new Input(canvas);
  const audio = new AudioSys();
  const game = new Game(renderer, input, audio, ui, assets);
  ui.bind(game, input, audio);
  ui.showTitle(game.best);
  // La musique du titre démarre au premier geste (les navigateurs l'exigent).
  input.onFirstGesture = () => {
    audio.init();
    if (game.state === 'title') audio.music('title');
  };

  // Les chiffres de dégâts sont dessinés sur le canvas : on précharge la police.
  void document.fonts?.load('20px "Jersey 25"');
  void document.fonts?.load('20px "DotGothic16"', '死');

  let last = performance.now();
  let failed = false;
  const loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    // Une erreur dans une image ne doit jamais figer le jeu : on la signale et on continue.
    try {
      game.frame(dt);
    } catch (err) {
      if (!failed) console.error(err);
      failed = true;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'play') game.togglePause();
  });
  return game;
}

// Accès console pour le débogage et les tests automatisés.
void boot().then((game) => {
  const w = window as unknown as { __cayenne: Game; __portrait: typeof portrait };
  w.__cayenne = game;
  w.__portrait = portrait;
});
