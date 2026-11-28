// Interface de l'échelle de Scoville : l'onglet « Piquant » du Jardin (un piment par ligne, avec
// ses rangs à monter ou descendre) et les petites mentions du piquant à l'écran titre, dans le HUD
// et sur l'écran de fin. Les règles elles-mêmes sont dans game/scoville.ts.

import './heat.css';
import { T } from '../core/i18n';
import type { Game } from '../game/game';
import { bestHeat, chosenHeat, clearHeat, heatRank, MAX_DEG, PEPPERS, SEEDS_PER_DEG, seedFactorText, setHeat, shuText } from '../game/scoville';

/** Remplit la liste du Jardin avec l'échelle. `pick` joue le son de choix ; `focus` désigne le
 * bouton à reprendre après un changement (« id:+ », « id:- » ou « all »). */
export function heatTab(list: HTMLElement, pick: () => void, focus?: string): void {
  list.innerHTML = '';
  const deg = chosenHeat();
  const best = bestHeat();
  const redo = (key: string): void => {
    pick();
    heatTab(list, pick, key);
  };

  // En tête : le total choisi, ce qu'il rapporte, le record, et de quoi tout éteindre.
  const head = document.createElement('div');
  head.className = 'g-row h-head' + (deg ? ' on' : '');
  const gain = Math.round(SEEDS_PER_DEG * 100);
  const sub = deg
    ? T(`Graines ${seedFactorText(deg)} à la récolte.`, `Seeds ${seedFactorText(deg)} at harvest.`)
    : T(`Chaque degré rend la partie plus dure et rapporte ${gain} % de graines en plus.`, `Each degree makes the run harder and yields ${gain}% more seeds.`);
  const rec = best > 0 ? T(` Fadeur vaincue jusqu’à ${best}°.`, ` Blandness beaten at up to ${best}°.`) : '';
  head.innerHTML = `<span class="g-kanji jp">辛</span><span class="g-body"><b>${T('Piquant', 'Heat')} <span class="h-deg">${deg}°</span> <small>/ ${MAX_DEG}°</small></b><em>${sub}${rec}</em></span>`;
  const off = document.createElement('button');
  off.type = 'button';
  off.className = 'btn g-act';
  off.dataset.h = 'all';
  off.textContent = T('Tout éteindre', 'Put all out');
  off.disabled = deg === 0;
  off.addEventListener('click', () => {
    clearHeat();
    redo('all');
  });
  head.appendChild(off);
  list.appendChild(head);

  // Un piment par ligne, du plus doux au plus fort.
  for (const p of PEPPERS) {
    const k = heatRank(p.id);
    const r = document.createElement('div');
    r.className = 'g-row h-row' + (k ? ' on' : '');
    const pips = `<i class="h-pips">${'◆'.repeat(k)}</i>${'◇'.repeat(p.max - k)}`;
    r.innerHTML = `<span class="g-kanji jp">${p.kanji}</span><span class="g-body"><b>${p.name} <small>${pips} · ${shuText(p.shu)} SHU</small></b><em>${p.desc(Math.max(1, k))}</em></span>`;
    const steps = document.createElement('span');
    steps.className = 'h-steps';
    const step = (op: '-' | '+'): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn g-act h-step';
      b.dataset.h = `${p.id}:${op}`;
      b.textContent = op === '+' ? `+${p.deg}°` : '−';
      b.disabled = op === '+' ? k >= p.max : k <= 0;
      b.setAttribute('aria-label', op === '+' ? T(`${p.name} : un rang de plus`, `${p.name}: one more rank`) : T(`${p.name} : un rang de moins`, `${p.name}: one less rank`));
      b.addEventListener('click', () => {
        setHeat(p.id, k + (op === '+' ? 1 : -1));
        redo(`${p.id}:${op}`);
      });
      steps.appendChild(b);
    };
    step('-');
    step('+');
    r.appendChild(steps);
    list.appendChild(r);
  }

  if (!focus) return;
  // Le bouton pressé peut s'être éteint (rang au bout) : on passe à son voisin.
  const [id] = focus.split(':');
  const want = list.querySelector<HTMLButtonElement>(`[data-h="${focus}"]`);
  const next =
    want && !want.disabled
      ? want
      : id === 'all'
        ? list.querySelector<HTMLButtonElement>('.h-step:not([disabled])')
        : list.querySelector<HTMLButtonElement>(`[data-h^="${id}:"]:not([disabled])`);
  next?.focus({ preventScroll: true });
}

/** Libellé du bouton de l'écran titre (une fois l'échelle ouverte). */
export function heatTitle(): string {
  const deg = chosenHeat();
  return deg
    ? `<span class="jp">辛</span> ${T(`Piquant ${deg}° · graines ${seedFactorText(deg)}`, `Heat ${deg}° · seeds ${seedFactorText(deg)}`)}`
    : `<span class="jp">辛</span> ${T('Échelle de Scoville : choisir son piquant', 'Scoville scale: choose your heat')}`;
}

/** À la suite des victoires, sur l'écran titre : le plus fort piquant vaincu. */
export function heatBestNote(): string {
  const best = bestHeat();
  return best > 0 ? T(` · à ${best}° de piquant`, ` · at ${best}° heat`) : '';
}

/** Le Carnet : le plus fort piquant vaincu. */
export function heatBook(): string {
  const best = bestHeat();
  return best > 0 ? `${best}° / ${MAX_DEG}°` : T('Pas encore : la Fadeur n’a été vaincue que sans piment.', 'Not yet: the Blandness has only been beaten without peppers.');
}

/** Ligne de l'écran de fin : défaite, ou victoire et record ; la première victoire annonce
 * l'échelle. Vide sans piquant. */
export function heatOver(g: Game): string {
  const deg = g.heat.deg;
  if (!deg && g.finale.won && g.finale.record.n === 1)
    return `<span class="jp">辛</span> ${T('L’échelle de Scoville s’ouvre au Jardin : du piquant, contre des graines.', 'The Scoville scale opens in the Garden: more heat, more seeds.')}`;
  if (!deg) return '';
  const seeds = T(`graines ${seedFactorText(deg)}`, `seeds ${seedFactorText(deg)}`);
  if (!g.finale.won) return `<span class="jp">辛</span> ${T(`Piquant ${deg}°`, `Heat ${deg}°`)} · ${seeds}`;
  const best = bestHeat();
  const rec = g.finale.hotter ? T(' · nouveau record', ' · new record') : best > deg ? T(` · record : ${best}°`, ` · record: ${best}°`) : '';
  return `<span class="jp">辛</span> ${T(`Vaincue à ${deg}° de piquant`, `Beaten at ${deg}° heat`)} · ${seeds}${rec}`;
}
