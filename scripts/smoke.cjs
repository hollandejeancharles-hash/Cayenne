// Test de fumée : joue le début d'une partie dans Chromium sans écran et vérifie
// l'enchaînement titre → cinématique → vague → cartes → vague suivante → gardien, sans aucune erreur.
// Prérequis : `npm run build` et Playwright disponible (préinstallé dans l'environnement cloud).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright est introuvable. Installez-le (`npm i -D playwright && npx playwright install chromium`) ou lancez ce test dans l\'environnement cloud.');
  process.exit(2);
}

const dist = path.join(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };

function serve() {
  return new Promise((resolve) => {
    const srv = http
      .createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]);
        const file = path.join(dist, rel === '/' ? 'index.html' : rel);
        if (!file.startsWith(dist) || !fs.existsSync(file)) {
          res.writeHead(404);
          return res.end();
        }
        // Les navigateurs lisent la vidéo par morceaux : le serveur doit honorer « Range ».
        const size = fs.statSync(file).size;
        const type = TYPES[path.extname(file)] || 'application/octet-stream';
        const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
        if (range) {
          const a = +range[1];
          const b = range[2] ? +range[2] : size - 1;
          res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1 });
          fs.createReadStream(file, { start: a, end: b }).pipe(res);
        } else {
          res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
          fs.createReadStream(file).pipe(res);
        }
      })
      .listen(0, () => resolve(srv));
  });
}

(async () => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ est absent : lancez `npm run build` avant le test.');
    process.exit(2);
  }
  const srv = await serve();
  const browser = await chromium.launch();
  // Le test lit les textes français : navigateur réglé en français (sinon le jeu passe en anglais).
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`erreur : ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('[art]')) problems.push(`console : ${m.text()}`);
  });
  const state = () =>
    page.evaluate(() => {
      const g = window.__cayenne;
      return { state: g.state, wave: g.director.wave, enemies: g.enemies.length, hp: g.player.hp, powers: Object.keys(g.player.powers).length };
    });
  const check = (ok, label) => {
    console.log(`${ok ? '✓' : '✗'} ${label}`);
    if (!ok) problems.push(label);
  };

  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => !!window.__cayenne);
  check((await state()).state === 'title', "l'écran titre s'affiche");

  // Première partie : le prologue joué par le moteur s'ouvre, sans portrait de Cayenne ;
  // Entrée achève la narration puis passe au tableau suivant, Échap rend la main.
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__cayenne.state === 'cine' && !window.__cayenne.cine.busy, null, { timeout: 25000 });
  check(await page.isVisible('#cine'), "la première partie s'ouvre sur le prologue animé");
  check(
    await page.evaluate(() => window.__cayenne.cine.scenes.every((s) => !s.talk)) && (await page.isHidden('#talk')),
    "aucun portrait de Cayenne dans la cinématique d'ouverture",
  );
  await page.waitForFunction(() => document.querySelector('#cine-text').textContent.length > 0);
  await page.keyboard.press('Enter');
  check(!(await page.evaluate(() => window.__cayenne.ui.cineTyping())), 'Entrée achève la narration en cours');
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__cayenne.cine && window.__cayenne.cine.i === 1 && !window.__cayenne.cine.busy, null, { timeout: 15000 });
  check(true, 'Entrée passe au tableau suivant (transition en mosaïque)');
  await page.keyboard.press('Escape');
  // Avant la vague 1 de la toute première partie, le jeu propose l'entraînement : « Plus tard ».
  await page.waitForSelector('#dojo-ask', { timeout: 15000 });
  check(/Apprendre les gestes/.test(await page.textContent('#dojo-ask')), "la première partie propose l'entraînement");
  await page.click('#dojo-ask .btn:not(.primary)');
  await page.waitForFunction(() => window.__cayenne.state === 'play' && !window.__cayenne.cine, null, { timeout: 15000 });
  check(await page.isHidden('#cine'), 'Échap passe le prologue et lance la partie');

  await page.waitForFunction(() => window.__cayenne.director.wave === 1 && window.__cayenne.enemies.length > 0, null, { timeout: 15000 });
  check(true, 'la vague 1 fait apparaître des ennemis');

  // Akimbo : maintenir le tir vide le chargeur, qui se regarnit ensuite tout seul.
  await page.mouse.move(900, 300);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(500);
  await page.mouse.up({ button: 'right' });
  const ammo = await page.evaluate(() => window.__cayenne.player.ammo);
  check(ammo < 12, 'les akimbo tirent (chargeur entamé)');
  await page.waitForFunction(() => window.__cayenne.player.ammo === window.__cayenne.player.ammoMax, null, { timeout: 8000 });
  check(true, 'le chargeur se regarnit');

  // Quelques coups dans le vide, une ruée : rien ne doit planter.
  await page.mouse.move(900, 300);
  await page.mouse.down();
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.press('Space');
  await page.mouse.click(900, 300, { button: 'right' });
  await page.keyboard.up('KeyD');
  await page.mouse.up();

  await page.evaluate(() => {
    const g = window.__cayenne;
    g.director.queue = [];
    for (const e of [...g.enemies]) g.killEnemy(e, true);
  });
  await page.waitForFunction(() => window.__cayenne.state === 'cards', null, { timeout: 10000 });
  check((await page.locator('.card').count()) === 3, 'trois cartes sont proposées en fin de vague');

  await page.click('.card:nth-child(2)');
  await page.waitForFunction(() => window.__cayenne.director.wave === 2, null, { timeout: 10000 });
  const s = await state();
  check(s.state === 'play' && s.powers === 1, 'la carte choisie est acquise et la vague 2 démarre');

  // Saut à la vague 4 : la suivante doit amener le gardien du biome.
  await page.evaluate(() => {
    const g = window.__cayenne;
    g.director.wave = 4;
    g.director.queue = [];
    for (const e of [...g.enemies]) g.killEnemy(e, true);
  });
  await page.waitForFunction(() => window.__cayenne.state === 'cards', null, { timeout: 10000 });
  await page.keyboard.press('Digit1');
  // Une rencontre peut s'ouvrir après la carte (une chance sur trois) : on prend sa première option.
  await page.waitForFunction(
    () => {
      const g = window.__cayenne;
      if (g.state === 'event') g.chooseEvent(0);
      return !!g.boss;
    },
    null,
    { timeout: 15000, polling: 200 },
  );
  check((await page.evaluate(() => window.__cayenne.boss.def.name)) === 'Roi Gelée', 'le gardien du biome apparaît à la vague 5');
  // Son entrée ouvre un dialogue à portraits ; Échap le passe et sa bannière tombe.
  await page.waitForFunction(() => window.__cayenne.state === 'talk' && window.__cayenne.talk.wait <= 0, null, { timeout: 15000 });
  check((await page.isVisible('#talk-hero')) && (await page.textContent('#talk-name')) === 'Roi Gelée', 'le gardien prend la parole, face au portrait de Cayenne');
  await page.keyboard.press('Enter'); // achève la réplique…
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter'); // …puis passe à la suivante
  await page.waitForFunction(() => document.querySelector('#talk-name').textContent === 'Cayenne', null, { timeout: 5000 });
  check(true, 'Cayenne lui répond');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__cayenne.state === 'play', null, { timeout: 5000 });
  check((await page.textContent('#banner .b-title')) === 'Roi Gelée', 'le combat reprend sous la bannière du gardien');

  await browser.close();
  srv.close();
  if (problems.length) {
    console.error('\nÉchec :\n- ' + problems.join('\n- '));
    process.exit(1);
  }
  console.log('\nTest de fumée réussi.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
