# NOVA STUDIO ULTIMATE — Architecture

## Principe
Le moteur audio est **indépendant de l'interface** : `js/engine.js` ne connaît
que le modèle de projet (`js/project.js`). L'UI (`js/app.js`) orchestre.

## Modules
| Module | Rôle |
|---|---|
| `js/engine.js` | AudioContext temps réel : synthèse (12 instruments génératifs), batterie synthétisée, EQ/comp/réverb à convolution/delay par piste, séquenceur, rendu hors-ligne WAV, analyseurs |
| `js/project.js` | Modèle sérialisable : pistes, clips MIDI/audio, export MIDI SMF réel |
| `js/ai.js` | NOVA AI locale : progressions, mélodies, basses, rythmiques par genre (gospel, afrobeat, hip-hop, EDM, jazz, R&B, reggae), analyse de mix, parsing d'instructions |
| `js/app.js` | UI : timeline, piano roll, step sequencer, mixer, mastering, enregistrement micro, export |

## Performances
- Thread audio jamais bloqué par l'UI (Web Audio : le rendu est natif).
- `latencyHint: 'interactive'` pour une latence minimale.
- Mesures de niveau via `AnalyserNode` (aucun calcul coûteux dans la boucle audio).

## Feuille de route native (Phase 10)
Le moteur Web Audio est le socle **web**. La version desktop native (JUCE/C++,
VST3/CLAP/AU, ASIO/WASAPI/Core Audio) réutilisera le même modèle de projet
(JSON) et les mêmes algorithmes de génération (portés en C++). Voir `docs/ROADMAP.md`.
