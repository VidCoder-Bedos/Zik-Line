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

## 5b. Web demo (instant, no install)
`web/` is a static build of the browser version of NOVA (HTML + ES modules, no backend).
- Locally: `python3 -m http.server 8000 --directory web` → http://localhost:8000
- GitHub Pages: enable *Settings → Pages → Source = GitHub Actions*; the included
  `.github/workflows/pages.yml` then publishes `web/` on every push.
- Any static host works: Netlify/Vercel can be connected directly to this repo —
  `netlify.toml` and `vercel.json` already set `publish/output = web`, so there is
  no build step and no configuration to do.
- GitHub Pages needs a one-time click by the repo owner: *Settings → Pages →
  Source = GitHub Actions* (API tokens cannot enable it: HTTP 403 verified).
Audio in the browser uses Web Audio (needs a click to start, per browser policy).

## 5c. Vercel — dépannage (page qui ne s'ouvre pas)

| Symptôme | Cause | Correctif |
|---|---|---|
| `404: NOT_FOUND` | la branche de production (`main`) ne contient pas `web/` | fusionner la PR, ou dans Vercel → Settings → Git → Production Branch = la branche qui contient `web/` |
| `404` alors que `web/` existe | **Root Directory** réglé sur `web` dans le dashboard **et** `outputDirectory: web` dans `vercel.json` ⇒ Vercel cherche `web/web` | Root Directory = *vide* (racine du dépôt). `vercel.json` gère déjà `outputDirectory: web` |
| Page blanche, aucune erreur | modules ES bloqués (MIME) ou mauvais chemin | `vercel.json` force `text/javascript` sur `/js/*` (présent). Vérifier que l'URL est `https://<projet>.vercel.app/` et non `/index.html` d'un proxy |
| Page d'aiguillage « Ouverture de l'application… » | la racine est publiée au lieu de `web/` | c'est le fichier `index.html` anti-404 : il redirige vers `/web/`. Corriger Root Directory pour servir directement l'app |
| Ancienne version affichée | cache | le site envoie `Cache-Control: no-cache`; faire Ctrl+F5 |

Diagnostic rapide : ouvrir `https://<projet>.vercel.app/web/` directement, puis `https://<projet>.vercel.app/js/app.js`
(doit renvoyer du JavaScript, pas du HTML).

## 6. To move to a GUI app
Requires: JUCE license (AGPL or commercial), Windows machine for WASAPI/ASIO validation,
~Phase 1b work described in documentation/DEVELOPMENT_ROADMAP.md.
