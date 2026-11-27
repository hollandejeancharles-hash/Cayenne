// Assemble le build Vite en un seul fichier jouable (CSS, JS et sprites en ligne).
//   dist/single/cayenne.html           page autonome
//   dist/single/cayenne.fragment.html  même contenu sans <html>/<head>/<body>, pour les hôtes
//                                      qui fournissent leur propre squelette de page
//   dist/single/*.ogg, *.wav, *.mp4    musiques, bruitages et cinématique, chargés à côté de la page
// Ouverte en file://, la page ne peut pas lire ces fichiers : le son est alors synthétisé.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const out = join(dist, 'single');
const html = readFileSync(join(dist, 'index.html'), 'utf8');

const cssHref = html.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"/)?.[1];
const jsSrc = html.match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/)?.[1];
const fonts = html.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com[^"]+)"/)?.[1];
if (!cssHref || !jsSrc || !fonts) throw new Error("build-single : index.html inattendu, lancez d'abord `npm run build`.");

const css = readFileSync(join(dist, cssHref), 'utf8');
const js = readFileSync(join(dist, jsSrc), 'utf8').replace(/<\/script/gi, '<\\/script');

const body = `<div id="app"></div>\n<script type="module">\n${js}\n</script>`;
const head = `<link rel="stylesheet" href="${fonts}">\n<style>\n${css}\n</style>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, 'cayenne.html'),
  `<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">\n<title>Cayenne</title>\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`,
);
writeFileSync(join(out, 'cayenne.fragment.html'), `<title>Cayenne</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n${head}\n${body}\n`);

const audio = readdirSync(join(dist, 'assets')).filter((f) => /\.(ogg|wav)$/.test(f));
const video = readdirSync(join(dist, 'assets')).filter((f) => /\.mp4$/.test(f));
for (const f of [...audio, ...video]) copyFileSync(join(dist, 'assets', f), join(out, f));
writeFileSync(join(out, 'audio-files.json'), JSON.stringify(audio));
console.log(`cayenne.html : ${((css.length + js.length) / 1024).toFixed(0)} Ko (CSS, JS, sprites) + ${audio.length} fichiers audio + ${video.join(', ') || 'aucune vidéo'}`);
