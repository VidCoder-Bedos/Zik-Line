#!/usr/bin/env node
// Build du site NOVA pour hébergement statique (Vercel / Netlify / Pages).
// Aucune dépendance : copie web/ -> public/ et écrit version.json.
import { cp, mkdir, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'web');
const out = join(root, 'public');

if (!existsSync(src)) { console.error('ERREUR : dossier web/ introuvable'); process.exit(1); }

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(src, out, { recursive: true });

let commit = 'local', ref = 'local';
try { commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch {}
try { ref = execSync('git rev-parse --abbrev-ref HEAD', { cwd: root }).toString().trim(); } catch {}
await writeFile(join(out, 'version.json'), JSON.stringify(
  { commit, ref, date: new Date().toISOString(), app: 'NOVA STUDIO ULTIMATE' }, null, 2));

// Vérifications : les fichiers critiques doivent exister
const required = ['index.html', 'css/style.css', 'js/app.js', 'js/engine.js', 'js/project.js', 'js/ai.js'];
for (const f of required) {
  if (!existsSync(join(out, f))) { console.error(`ERREUR : ${f} manquant dans public/`); process.exit(1); }
}
// L'application est servie à la racine de public/ : pas de sous-dossier /web/
if (existsSync(join(out, 'web'))) { console.error('ERREUR : public/web présent (chemin doublé)'); process.exit(1);
}
let total = 0, files = 0;
async function walk(d) { for (const e of await readdir(d, { withFileTypes: true })) {
  const p = join(d, e.name); if (e.isDirectory()) await walk(p);
  else { files++; total += (await stat(p)).size; } } }
await walk(out);

console.log(`NOVA : build OK -> public/  (${files} fichiers, ${(total / 1024).toFixed(0)} Ko)`);
console.log(`  commit ${commit} · branche ${ref}`);
