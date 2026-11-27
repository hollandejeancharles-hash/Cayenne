// Palette et polices de Cayenne, partagées par toutes les scènes.
import { continueRender, delayRender, staticFile } from 'remotion';

export const T = {
  ink: '#120b1c',
  lacquer: '#1d1430',
  lacquer2: '#2b1f47',
  jade: '#35c477',
  jadeSoft: '#96f5a8',
  piment: '#e8334a',
  pimentDeep: '#8f1630',
  gold: '#ffc857',
  paper: '#f6ead8',
  mist: '#a99fc4',
  display: '"Jersey 25", monospace',
  ui: '"Jersey 15", monospace',
  jp: '"DotGothic16", sans-serif',
};

/** Contour sombre des textes posés sur l'image. */
export const outline = (w: number, c = T.ink): string =>
  [`0 ${w}px 0 ${c}`, `0 -${w}px 0 ${c}`, `${w}px 0 0 ${c}`, `-${w}px 0 0 ${c}`, `${w}px ${w}px 0 ${c}`, `-${w}px ${w}px 0 ${c}`, `${w}px -${w}px 0 ${c}`, `-${w}px -${w}px 0 ${c}`].join(', ');

const FONTS: [string, string][] = [
  ['Jersey 25', 'fonts/jersey25.woff2'],
  ['Jersey 25', 'fonts/jersey25-ext.woff2'],
  ['Jersey 15', 'fonts/jersey15.woff2'],
  ['Jersey 15', 'fonts/jersey15-ext.woff2'],
  ['DotGothic16', 'fonts/dotgothic16-jp.woff2'],
];

let started = false;
/** Charge les polices avant le premier rendu. */
export function loadFonts(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  const handle = delayRender('polices');
  Promise.all(
    FONTS.map(([family, file]) => {
      const face = new FontFace(family, `url(${staticFile(file)})`);
      return face.load().then((f) => document.fonts.add(f));
    }),
  )
    .catch((e) => console.error(e))
    .finally(() => continueRender(handle));
}
