// Rend quelques images fixes de la cinématique pour la contrôler sans tout calculer.
// Usage : node stills.mjs 150 380 520 …   (numéros d'images)  → out/still-<n>.jpg
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import path from 'node:path';

const frames = process.argv.slice(2).map(Number);
const browserExecutable = process.env.CHROME_PATH || undefined;
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts') });
const composition = await selectComposition({ serveUrl, id: 'Intro', browserExecutable });
for (const frame of frames) {
  await renderStill({ composition, serveUrl, frame, output: `out/still-${String(frame).padStart(4, '0')}.jpg`, imageFormat: 'jpeg', jpegQuality: 88, browserExecutable });
  console.log('image', frame);
}
