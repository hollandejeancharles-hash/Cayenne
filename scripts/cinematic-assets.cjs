// Prépare la matière de la cinématique Remotion à partir du jeu lui-même :
//   cinematic/public/plates/*.jpg  — décors capturés dans les biomes (sans personnages)
//   cinematic/public/hero.png/.json — toutes les images d'animation de Cayenne, sur fond transparent
// Usage : `npm run build && node scripts/cinematic-assets.cjs`   (`--hero` : Cayenne seulement, les décors restent)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const dist = path.join(__dirname, '..', 'dist');
const out = path.join(__dirname, '..', 'cinematic', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

const serve = () =>
  new Promise((resolve) => {
    const srv = http
      .createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]);
        const file = path.join(dist, rel === '/' ? 'index.html' : rel);
        if (!file.startsWith(dist) || !fs.existsSync(file)) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      })
      .listen(0, () => resolve(srv));
  });

// Décors : [nom, acte (biome), graine, centre du cadre x, y, clairière x, y]
const PLATES = [
  ['garden', 4, 4128, 190, 70, 0, 0],
  ['forest', 1, 4160, 0, -12, 0, 0],
  ['void', 8, 4262, 20, 0, 0, 0],
  ['ash', 5, 4294, 0, -10, 0, 0],
];

(async () => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ est absent : lancez `npm run build` avant.');
    process.exit(2);
  }
  fs.mkdirSync(path.join(out, 'plates'), { recursive: true });
  const srv = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => !!window.__cayenne);
  await page.waitForTimeout(300);

  // ── Décors : on pose la caméra dans un biome vide et on relève le canvas ──
  for (const [name, ...where] of process.argv.includes('--hero') ? [] : PLATES) {
    const url = await page.evaluate(async (where) => {
      window.__cayenne.stage(...where);
      // Le décor se construit par morceaux : on laisse passer quelques images.
      for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r));
      return document.querySelector('#game').toDataURL('image/jpeg', 0.93);
    }, where);
    fs.writeFileSync(path.join(out, 'plates', `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('décor', name);
  }

  // ── Cayenne : toutes ses images d'animation ──
  const hero = await page.evaluate(() => {
    const rig = window.__cayenne.hero;
    const R = rig.constructor;
    const S = R.SIZE;
    const rows = [];
    for (const v of R.VIEWS) for (const [anim, n] of R.SHEET) rows.push([v, anim, n]);
    const c = document.createElement('canvas');
    c.width = 8 * S;
    c.height = rows.length * S;
    const x = c.getContext('2d');
    const index = {};
    rows.forEach(([v, anim, n], r) => {
      index[`${v}/${anim}`] = { row: r, n };
      for (let i = 0; i < n; i++) {
        rig.bake(v, anim, i);
        x.drawImage(rig.canvas, i * S, r * S);
      }
    });
    return { url: c.toDataURL('image/png'), index: { size: S, ax: rig.ax, ay: rig.ay, frames: index } };
  });
  fs.writeFileSync(path.join(out, 'hero.png'), Buffer.from(hero.url.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(out, 'hero.json'), JSON.stringify(hero.index));
  console.log('sprites de Cayenne :', Object.keys(hero.index.frames).length, 'animations');
  await browser.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
