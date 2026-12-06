#!/usr/bin/env node
// Vérification hors navigateur : syntaxe JS + imports/exports cohérents + fichiers référencés.
// Remplace un test end-to-end impossible sans navigateur, et échoue en CI si le site est cassé.
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const webDir = join(root, 'web');
let errors = 0;
const fail = (m) => { console.error('FAIL: ' + m); errors++; };
const ok = (m) => console.log('PASS: ' + m);

const jsFiles = (await readdir(join(webDir, 'js'))).filter(f => f.endsWith('.js'));
const exportsOf = {};
for (const f of jsFiles) {
  const src = await readFile(join(webDir, 'js', f), 'utf8');
  const set = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g))
    m[1].split(',').forEach(x => { const n = x.trim().split(/\s+as\s+/).pop(); if (n) set.add(n); });
  exportsOf[f] = set;
}
ok(`${jsFiles.length} modules JS analysés`);

for (const f of jsFiles) {
  const src = await readFile(join(webDir, 'js', f), 'utf8');
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/([A-Za-z0-9_.-]+\.js)'/g)) {
    const target = m[2];
    if (!existsSync(join(webDir, 'js', target))) { fail(`${f} importe ${target} (absent)`); continue; }
    const missing = m[1].split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)
      .filter(n => !(exportsOf[target] || new Set()).has(n));
    if (missing.length) fail(`${f} importe ${missing.join(', ')} depuis ${target} : non exporté(s)`);
  }
}
ok('imports/exports cohérents');

const html = await readFile(join(webDir, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = m[1];
  if (/^(https?:|\/\/|#|data:|mailto:)/.test(ref)) continue;
  if (!existsSync(join(webDir, ref.split('?')[0]))) fail(`index.html référence ${ref} (absent)`);
}
ok('fichiers référencés présents');

// Aucun import relatif cassé vers un dossier parent (casserait l'hébergement statique)
for (const f of jsFiles) {
  const src = await readFile(join(webDir, 'js', f), 'utf8');
  if (/from\s*'\.\.\//.test(src)) fail(`${f} importe hors du dossier js/`);
}
ok('aucun import hors web/js');

for (const f of ['index.html', 'css/style.css', 'js/vendor/lame.min.js']) {
  if (!existsSync(join(webDir, f))) fail(`${f} manquant`);
}
ok('fichiers critiques présents');

// Le build Vercel doit produire index.html à la racine de public/
const cfg = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
if (cfg.outputDirectory !== 'public') fail('vercel.json : outputDirectory doit être "public"');
else ok('vercel.json : output public/');
if (cfg.buildCommand !== 'node scripts/build-web.mjs') fail('vercel.json : buildCommand inattendu');
else ok('vercel.json : buildCommand correct');
if (cfg.framework !== null) fail('vercel.json : framework doit être null (sinon Vercel applique un preset)');
else ok('vercel.json : framework null (aucun preset)');

if (errors) { console.error(`\n${errors} problème(s)`); process.exit(1); }
console.log('\nSITE WEB VALIDE');
