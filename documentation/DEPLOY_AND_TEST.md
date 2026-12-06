# DEPLOY & TEST — NOVA Studio Ultimate 1.0.0-rc1

## 1. What "deploy" means today (honest)
NOVA is currently a **C++20 library + CLI**, not a GUI app. Deployment = build the binary yourself
or download the CI artifact. There is no installer, no signed .exe, no cloud service.

## 2. Build from source (verified on Linux, clean clone)
```bash
git clone https://github.com/VidCoder-Bedos/Zik-Line.git
cd Zik-Line
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j 4
ctest --test-dir build --output-on-failure   # 51/51 pass
./build/nova version                          # NOVA Studio Ultimate 1.0.0-rc1
```
Windows (MSVC): same commands in "Developer PowerShell for VS 2022"; binary at `build\Release\nova.exe`.
macOS: `brew install cmake` then same commands.

## 3. Manual smoke test
```bash
./build/nova render-demo out.wav      # 4 s stereo WAV, RMS > 0
./build/nova new-project p.json       # nova-project v2 JSON
./build/nova export-midi p.mid        # Standard MIDI File
./build/nova mixdown mix.wav
./build/nova master master.wav        # peak 0.99, LUFS ≈ -13
./build/nova export-stems stem        # one WAV per track
```
Open the WAVs in any player/DAW — they are standard PCM16 files.

## 4. Automated CI (added)
`.github/workflows/ci.yml` builds + runs ctest on ubuntu/windows/macos and uploads the `nova` binary.
Check: https://github.com/VidCoder-Bedos/Zik-Line/actions

## 5. What you CANNOT test yet
- GUI (does not exist — JUCE requires a commercial license)
- Real audio drivers WASAPI/ASIO (no JUCE backend)
- VST3/CLAP hosting, ML models, cloud licensing

## 5b. Déploiement web (Vercel — configuration par défaut)

Le dépôt est un projet Vercel standard : **aucune option à cocher dans le dashboard**.

```bash
npm run build     # → public/  (copie web/ + version.json, vérifie les fichiers critiques)
npm run check     # vérifie syntaxe JS, imports/exports, liens internes (échoue si cassé)
```

- Build command : `node scripts/build-web.mjs` (déjà dans `vercel.json`)
- Output directory : `public` (déjà dans `vercel.json`)
- Install command : aucune (zéro dépendance)
- Root Directory : **laisser vide** — surtout pas `web` ni `public`

Donc sur Vercel : *Add New Project → Import Git Repository → Deploy*. Rien d'autre.
Résultat : `https://<projet>.vercel.app/` sert directement l'application.
(.vercelignore exclut src/, tests/, documentation/ du déploiement.)

Netlify : `netlify.toml` fait la même chose (publish `public`, build `npm run build`).
GitHub Pages : publier le dossier `public/` (artifact de la CI `nova-web`).

## 5c. Réglages exacts dans l'assistant Vercel

| Champ de l'assistant | Valeur à choisir |
|---|---|
| **Framework Preset** | **Other** (surtout pas Vite / Next.js : NOVA n'utilise aucun bundler) |
| **Root Directory** | vide (racine du dépôt) |
| **Build Command** | `node scripts/build-web.mjs` — déjà lu depuis `vercel.json` |
| **Output Directory** | `public` — déjà lu depuis `vercel.json` |
| **Install Command** | vide — aucune dépendance (déjà neutralisé dans `vercel.json`) |
| **Environment Variables** | aucune |

`vercel.json` contient `"framework": null`, donc Vercel n'applique aucun preset et
n'essaie pas d'injecter un build Vite/Next. Si l'assistant propose un preset, choisir **Other**.

## 5d. Vercel — dépannage

| Symptôme | Cause | Correctif |
|---|---|---|
| `404: NOT_FOUND` | la branche de production ne contient pas le projet web | merger la PR, ou Settings → Git → Production Branch |
| `404` avec `web/` présent | Root Directory = `web` **et** output `public` ⇒ chemin doublé | Root Directory = vide |
| Page blanche sans message | modules ES servis avec un mauvais MIME | `vercel.json` force `text/javascript` sur `/js/*` (présent) |
| Ancienne version | cache navigateur | `Cache-Control: no-cache` + Ctrl+F5 |

Diagnostic : `https://<projet>.vercel.app/js/app.js` doit renvoyer du JavaScript, pas du HTML.

## 6. To move to a GUI app
Requires: JUCE license (AGPL or commercial), Windows machine for WASAPI/ASIO validation,
~Phase 1b work described in documentation/DEVELOPMENT_ROADMAP.md.
