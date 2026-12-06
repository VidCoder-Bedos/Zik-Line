# NOVA STUDIO ULTIMATE

### Create Without Limits

Station de production musicale de nouvelle génération : moteur audio temps réel,
séquenceur MIDI, studio d'enregistrement, console de mixage, mastering non
destructif, laboratoire sonore et assistant musical **NOVA AI** — dans un seul
environnement, sans dépendance externe à l'exécution.

---

## Démarrer en 10 secondes

```bash
npm start            # http://localhost:8000  (aucune compilation, aucun build)
```

Ou, sans Node :

```bash
python3 serve.py                 # recommandé : en-têtes no-cache + types MIME explicites
python3 -m http.server 8000      # équivalent minimal
```

> **Important** : l'application utilise des modules ES. Elle doit être servie en
> `http://` ou `https://` — ouvrir `index.html` directement en `file://` échoue
> (les navigateurs bloquent les imports de modules locaux).

Le projet est du JavaScript natif (modules ES) + Web Audio API. Aucun framework,
aucun bundler, aucun compte, aucune connexion réseau : tout fonctionne hors ligne.

Un projet de démonstration (afrobeat : batterie, basse, Rhodes, flûte) est chargé
au premier lancement pour que la lecture soit immédiatement audible.

## Vérifier que tout fonctionne

```bash
npm install    # une seule fois (jsdom, pour les tests)
npm test
```

La suite exécute l'application complète dans un DOM réel (jsdom) avec un mock
strict de `AudioContext`/`OfflineAudioContext` qui **rejette les valeurs NaN et
les rampes exponentielles vers 0**, exactement comme un navigateur :

```
43/43 tests réussis
Audio : 1250 oscillateurs, 694 sources, 1944 départs, 2094 arrêts, 720 buffers
```

Elle vérifie notamment : la batterie produit réellement des sources de bruit,
`Stop` coupe toutes les sources planifiées, le solo/le mute filtrent les
événements, l'export WAV produit un RIFF 16/24/32 bits valide, les stems sont
rendus piste par piste, l'IA ne modifie jamais le projet sans acceptation,
l'audio enregistré survit à la sauvegarde, et l'historique annule/rétablit.

## Ce qui est réellement opérationnel

| Domaine | Détail |
|---|---|
| **Moteur audio** | `AudioContext` interactif, scheduler à look-ahead (aucun calcul lourd dans le thread audio), bus master avec chaîne de mastering |
| **Multipiste** | Pistes MIDI + audio illimitées, clips déplaçables/étirables/dupliqués, édition non destructive, undo/redo (60 niveaux) |
| **Composition** | Piano Roll canvas (grille 1/4 → 1/32, vélocité, gammes surlignées), step sequencer 16 pas × 8 lanes, quantification avec force, humanisation, transposition, harmonisation, arpèges, détection de tonalité |
| **Instruments** | 15 timbres synthétisés (piano additif, Rhodes FM, Hammond, orgue gospel, basses, leads, pads, cordes, cuivres, flûte, kora/pluck, guitare, marimba, synthé) + batterie 13 éléments (kick, snare, rim, clap, hats, shaker, djembé, congas, toms, agogo, cloche, crash, ride) |
| **Enregistrement** | Micro réel (`getUserMedia` + `MediaRecorder` + `decodeAudioData`), monitoring, gain d'entrée, capture MIDI du clavier, liste des prises |
| **Mixage** | Gain, pan, EQ 3 bandes, compresseur, envois réverb (convolution) et delay synchronisé, bus de groupes, 9 presets de chaîne, mesure de niveau par piste |
| **Mastering** | Analyse spectrale, LUFS-M (pondération K réelle), crête, saturation tanh, largeur mid/side, limiteur, A/B bypass — **toujours non destructif** |
| **Export** | WAV 16/24/32 bits à 44,1–96 kHz (rendu hors-ligne **identique** au monitoring), **MP3 128–320 kb/s**, stems par piste, MIDI type 1, import MIDI |
| **NOVA AI** | 100 % local : progressions (14 genres), mélodies, basses, rythmes, arpèges, harmonisation, arrangement, paroles par gabarits, analyse de mixage, suggestion de mastering. Toujours prévisualisable / acceptable / annulable |
| **Sound Design** | Éditeur d'échantillon : normalisation, inversion, rognage de silence, fondus, gain, détection de transitoires, export · **étirement WSOLA (0,25×–4×) à hauteur constante** et **transposition ±12 demi-tons à durée constante** |
| **Projet** | Sauvegarde `.nova.json` **avec les prises audio embarquées**, autosave toutes les 15 s, récupération de session, versions locales, commentaires horodatés |

Tout ce qui n'est pas encore au niveau (plugins natifs, séparation de sources,
cloud, phase vocoder, FLAC/OGG, correction vocale…) est
listé **explicitement** dans l'onglet **Aide / État** avec la mention
« en développement ». Aucune fonction affichée n'est un bouton décoratif.

## Organisation

```
index.html             interface (9 espaces de travail)
css/style.css          direction artistique
js/engine.js           moteur audio : synthèse, séquenceur, mastering, rendu hors-ligne, WAV
js/project.js          modèle de projet, sérialisation, export/import MIDI, buffers audio
js/ai.js               NOVA AI : règles musicales, analyse, langage naturel
js/app.js              orchestration UI (timeline, piano roll, mixer, IA, export…)
tests/                 suite d'intégration headless (jsdom + mock Web Audio strict)
js/vendor/lame.min.js  encodeur MP3 (lamejs, LGPL — voir THIRD_PARTY.md)
docs/ARCHITECTURE.md   architecture, flux du signal, décisions techniques
docs/ROADMAP.md        feuille de route par phases, avec l'état réel
docs/USER_GUIDE.md     guide d'utilisation par espace de travail
```

## Déploiement

Le site est entièrement statique et se publie tel quel :

```bash
npm run build:site        # → _site/  (≈ 190 Ko)
npm run package:deploy    # → deploy/nova-studio-ultimate.zip (≈ 57 Ko)
```

- **Netlify Drop** : glisser `_site/` sur <https://app.netlify.com/drop> — URL immédiate.
- **Netlify / Vercel / Cloudflare Pages connectés au dépôt** : configuration déjà
  fournie (`netlify.toml`, `vercel.json`, `_headers`) → **chaque push republie le site**.
- Le pied de page affiche le commit réellement en ligne (`version.json`).

Détail des quatre options, prérequis et vérifications : [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Si la page ne s'affiche pas

1. Vérifier que l'URL est bien `http://localhost:8000` (ou l'URL de prévisualisation),
   **pas** `file:///…/index.html`.
2. Un bandeau rouge en bas de page affiche désormais toute erreur JavaScript et
   l'état du démarrage (`window.__novaBoot`) — plus d'écran vide silencieux.
3. Redémarrer le serveur : `npm start` (en-têtes `no-store`, donc jamais de vieux
   module en cache). En cas de doute : `Ctrl+Maj+R` dans le navigateur.
4. Le son nécessite un clic (politique navigateur) : cliquer une fois sur la page,
   puis `▶`. Le micro nécessite une autorisation et un contexte sécurisé.

## Raccourcis

`Espace` lecture/pause · `R` capture MIDI · `L` boucle · `Ctrl+S` sauvegarde ·
`Ctrl+Z` / `Ctrl+Y` annuler/rétablir · `Suppr` supprimer le clip sélectionné ·
`A W S E D F T G Y H U J K` clavier virtuel · `Alt+clic` sur la règle = marqueur ·
`Maj+glisser` sur la règle = région de boucle.

## Notes d'honnêteté

- L'export WAV réutilise **exactement** les mêmes fonctions de synthèse et la même
  chaîne de pistes que la lecture : ce que vous entendez est ce qui est exporté.
- Les prises audio sont encodées en WAV dans le fichier projet ; l'autosave, plus
  léger, conserve le MIDI et le mixage (précisé dans l'interface).
- Le mastering ne s'applique jamais automatiquement : la chaîne doit être activée,
  et le bouton A/B permet de revenir au signal direct à tout instant.
