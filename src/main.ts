// Point d'entrée : assemble le moteur, l'interface et la boucle d'animation.

import './style.css';
import { Assets } from './core/assets';
import { AudioSys } from './core/audio';
import { LANG } from './core/i18n';
import { Input } from './core/input';
import { Renderer } from './core/renderer';
import { Game } from './game/game';
import { MELEE, RANGED } from './game/arsenal';
import { AFFIXES, forceAffix, type AffixId } from './game/elites';
import type { Enemy } from './game/enemies';
import { UPGRADE_BY_ID } from './game/upgrades';
import { biomeForAct } from './game/world';
import { UI } from './ui/ui';

async function boot(): Promise<Game> {
  document.documentElement.lang = LANG;
  const app = document.getElementById('app')!;
  const assets = await Assets.load();
  const ui = new UI(app);
  const canvas = app.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = new Renderer(canvas);
  renderer.setAtlas(assets.vfx);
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
  // Si la machine peine avec les effets au maximum (moins de ~40 images par seconde pendant
  // plusieurs secondes de jeu), on passe une fois pour toutes en effets équilibrés.
  let slow = 0;
  let watched = 0;
  const loop = (now: number): void => {
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, Math.max(0, raw));
    last = now;
    if (renderer.quality === 2 && game.state === 'play' && !document.hidden && raw < 0.5) {
      watched += raw;
      if (raw > 0.025) slow += raw;
      if (watched > 6) {
        if (slow / watched > 0.6) {
          renderer.quality = 1;
          game.vfx.density = 0.6;
          console.info('[post] machine lente : effets équilibrés');
        }
        watched = slow = 0;
      }
    }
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
  const w = window as unknown as { __cayenne: Game; __biomeForAct: typeof biomeForAct; __RANGED: typeof RANGED; __MELEE: typeof MELEE; __UPGRADES: typeof UPGRADE_BY_ID };
  w.__cayenne = game;
  w.__biomeForAct = biomeForAct;
  w.__RANGED = RANGED;
  w.__MELEE = MELEE;
  w.__UPGRADES = UPGRADE_BY_ID;
  // Variantes d'élites : liste, et de quoi en imposer une à un ennemi (tests).
  (window as unknown as { __ELITES: unknown }).__ELITES = { AFFIXES, force: (e: Enemy, ids: AffixId[]) => forceAffix(game, e, ids) };
});
