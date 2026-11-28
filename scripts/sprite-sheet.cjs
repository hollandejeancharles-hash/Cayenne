// Planche de sprites de Cayenne : toutes les images d'animation, dans ses cinq vues dessinées
// (les trois vues de côté se retournent en miroir : huit directions en jeu).
// Usage : `npm run build && npm run sheet` → docs/cayenne-sprites.png
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const dist = path.join(__dirname, '..', 'dist');
const out = path.join(__dirname, '..', 'docs', 'cayenne-sprites.png');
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

(async () => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ est absent : lancez `npm run build` avant.');
    process.exit(2);
  }
  const srv = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => !!window.__cayenne);
  const res = await page.evaluate(async () => {
    await Promise.all([document.fonts.load('20px "Jersey 25"'), document.fonts.load('14px "Jersey 15"')]).catch(() => {});
    const rig = window.__cayenne.hero;
    const R = rig.constructor;
    const NAMES = { idle: 'Repos', run: 'Course', slash: 'Taille', heavy: 'Coup lourd', thrust: 'Estocade', dash: 'Ruée', akimbo: 'Akimbo', gunrun: 'Tir en course', hurt: 'Touché', cheer: 'Victoire', fall: 'Chute' };
    const VIEWS = { front: 'face', front34: '¾ face', side: 'profil', back34: '¾ dos', back: 'dos' };
    const LAYOUT = [['idle', 'run'], ['slash', 'heavy', 'thrust'], ['akimbo', 'gunrun', 'dash'], ['hurt', 'cheer', 'fall']];
    const count = Object.fromEntries(R.SHEET);
    const S = 2; // agrandissement
    const CW = 56; // fenêtre utile autour de l'ancre
    const CH = 52;
    const cell = CW * S;
    const GAP = 26;
    const LEFT = 76;
    const HEAD = 30;
    const TOP = 74;
    const rowW = (row) => row.reduce((w, a) => w + count[a] * cell, 0) + (row.length - 1) * GAP;
    const W = LEFT + Math.max(...LAYOUT.map(rowW)) + 24;
    const blockH = HEAD + R.VIEWS.length * CH * S + GAP;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = TOP + LAYOUT.length * blockH;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#1d1430';
    x.fillRect(0, 0, c.width, c.height);
    const frames = R.SHEET.reduce((n, [, k]) => n + k, 0);
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#f6ead8';
    x.font = '34px "Jersey 25", monospace';
    x.fillText('CAYENNE', 20, 40);
    x.fillStyle = '#ffc857';
    x.font = '17px "Jersey 15", monospace';
    x.fillText(`${R.SHEET.length} animations · ${frames} images par vue · ${R.VIEWS.length} vues dessinées (8 directions en miroir) · ${frames * R.VIEWS.length} images`, 172, 38);
    LAYOUT.forEach((row, r) => {
      const y0 = TOP + r * blockH;
      x.font = '15px "Jersey 15", monospace';
      R.VIEWS.forEach((v, k) => {
        x.fillStyle = '#a99fc4';
        x.fillText(VIEWS[v], 16, y0 + HEAD + k * CH * S + CH * S * 0.62);
      });
      let x0 = LEFT;
      for (const anim of row) {
        const n = count[anim];
        x.fillStyle = '#e8334a';
        x.fillRect(x0, y0 + 6, 4, 16);
        x.fillStyle = '#f6ead8';
        x.font = '20px "Jersey 25", monospace';
        x.fillText(NAMES[anim], x0 + 10, y0 + 21);
        x.fillStyle = '#a99fc4';
        x.font = '14px "Jersey 15", monospace';
        x.fillText(`${n} images`, x0 + 14 + x.measureText('').width + NAMES[anim].length * 11, y0 + 21);
        R.VIEWS.forEach((v, k) => {
          for (let i = 0; i < n; i++) {
            const cx = x0 + i * cell;
            const cy = y0 + HEAD + k * CH * S;
            x.fillStyle = (i + k) % 2 ? '#241a3b' : '#2b1f47';
            x.fillRect(cx, cy, cell, CH * S);
            rig.bake(v, anim, i);
            x.drawImage(rig.canvas, rig.ax - CW / 2, rig.ay - 41, CW, CH, cx, cy, cell, CH * S);
          }
        });
        x0 += n * cell + GAP;
      }
    });
    return { url: c.toDataURL('image/png'), w: c.width, h: c.height, frames: frames * R.VIEWS.length };
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(res.url.split(',')[1], 'base64'));
  console.log(`docs/cayenne-sprites.png — ${res.frames} images, ${res.w}×${res.h}`);
  await browser.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
