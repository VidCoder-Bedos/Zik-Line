#!/usr/bin/env node
/**
 * NOVA STUDIO ULTIMATE — construction de l'artefact statique.
 * Utilisé par GitHub Actions, Netlify, Vercel et Cloudflare Pages : une seule
 * source de vérité pour ce qui est réellement publié.
 *
 *   node scripts/build-site.mjs [--out _site]
 *
 * Produit : index.html, css/, js/, version.json, _headers, robots.txt
 * Jamais inclus : node_modules, tests, docs, .git.
 */
import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.indexOf('--out');
const out = path.resolve(root, outArg > -1 ? process.argv[outArg + 1] : '_site');

const ASSETS = ['index.html', 'css', 'js', 'favicon.ico'];

function git(cmd, fallback = '') {
  try { return execSync(cmd, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
  catch { return fallback; }
}

async function sizeOf(target) {
  const info = await stat(target);
  if (!info.isDirectory()) return info.size;
  let total = 0;
  for (const entry of await readdir(target, { withFileTypes: true })) {
    total += await sizeOf(path.join(target, entry.name));
  }
  return total;
}

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const copied = [];
  for (const asset of ASSETS) {
    const from = path.join(root, asset);
    if (!existsSync(from)) continue;
    await cp(from, path.join(out, asset), { recursive: true });
    copied.push(asset);
  }

  const missing = ['index.html', 'css/style.css', 'js/app.js', 'js/engine.js', 'js/project.js', 'js/ai.js']
    .filter(f => !existsSync(path.join(out, f)));
  if (missing.length) throw new Error(`Fichiers critiques manquants : ${missing.join(', ')}`);

  const commit = process.env.GITHUB_SHA?.slice(0, 7) || git('git rev-parse --short HEAD', 'local');
  const ref = process.env.GITHUB_REF_NAME || git('git rev-parse --abbrev-ref HEAD', 'local');
  const version = { commit, ref, date: new Date().toISOString(), app: 'NOVA STUDIO ULTIMATE' };
  await writeFile(path.join(out, 'version.json'), JSON.stringify(version, null, 2));

  // En-têtes communs Netlify / Cloudflare Pages
  await writeFile(path.join(out, '_headers'), [
    '/*',
    '  Cache-Control: no-store, no-cache, must-revalidate, max-age=0',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '',
  ].join('\n'));

  await writeFile(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n');

  const bytes = await sizeOf(out);
  console.log(`NOVA STUDIO ULTIMATE — artefact prêt dans ${path.relative(root, out) || '.'}`);
  console.log(`  version : ${commit} (${ref})`);
  console.log(`  fichiers : ${copied.join(', ')}, version.json, _headers, robots.txt`);
  console.log(`  taille : ${(bytes / 1024).toFixed(1)} Ko`);
}

main().catch((err) => { console.error('Échec de la construction :', err.message); process.exit(1); });
