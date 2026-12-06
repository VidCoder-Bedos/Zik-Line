# NOVA STUDIO ULTIMATE — Architecture

## 1. Principes

1. **Le moteur audio ne connaît pas l'interface.** `js/engine.js` ne dépend que
   du modèle (`js/project.js`). L'UI (`js/app.js`) orchestre et observe.
2. **La synthèse est partagée.** Chaque timbre est décrit par une fonction
   `(ctx, dest, …) → nœuds`, utilisable avec un `AudioContext` (temps réel) ou un
   `OfflineAudioContext` (export). L'export est donc **le même signal** que le
   monitoring, pas une approximation.
3. **Aucune fonction décorative.** Une action affichée produit un son, une
   mesure, un fichier ou une modification du modèle. Le reste est marqué
   « en développement » dans l'onglet Aide / État.
4. **Le thread audio n'est jamais bloqué.** La synthèse ne fait que créer des
   nœuds et programmer des paramètres ; toute la logique (rendu DOM, analyse,
   IA) tourne dans le thread principal, hors du graphe audio.

## 2. Flux du signal

```
                   ┌──────────── bus d'effets partagés ────────────┐
                   │  Convolver (réverb)         Delay + feedback │
                   └──────▲──────────────────────────▲────────────┘
                          │                          │
 piste ──► HP 28 Hz ──► EQ bas ──► EQ médium ──► EQ aigu ──► Compresseur
                                                              │
                                                    Gain ──► Pan ──► Analyseur
                                                                       │
                                          bus de groupe (gain/mute) ◄──┤
                                                                       │
                                                                  Master (gain)
                                                                       │
                            Saturation (tanh, dry/wet) ──► Largeur M/S ──► Limiteur
                                                                       │
                                              Bypass A/B ──► Analyseur ──► Sortie
```

- Les **sends** réverb/delay partent après le compresseur de piste : la
  compression n'est pas « envoyée » dans l'effet (comportement standard).
- Le **bus master** est le seul endroit où le mastering agit. La source des
  pistes n'est jamais modifiée : le traitement est **non destructif**.
- **A/B** : un gain de bypass et un gain de chaîne se croisent en 10 ms ; le
  limiteur continue de tourner mais sa sortie est coupée.

## 3. Séquenceur

- **Look-ahead** : un `setInterval` de 25 ms programme les événements jusqu'à
  250 ms en avance. Aucun `setTimeout` par note.
- Les événements sont triés une fois par lecture (`_buildEvents`) et parcourus
  par un index, ce qui rend le coût linéaire même sur plusieurs milliers de notes.
- **Boucle** : à chaque cycle, `_cycleOrigin` avance de la durée exacte de la
  région ; les événements hors région sont ignorés, les clips audio et le
  métronome sont replanifiés.
- **Solo / mute** : filtrés à la construction des événements (une piste muette ou
  non-solo n'entre jamais dans le graphe).
- **Automation** : les points `{beat, value}` sont convertis en rampes linéaires
  programmées sur `GainNode`/`StereoPannerNode` au démarrage de la lecture.

## 4. Synthèse

Chaque instrument est construit sans sample : oscillateurs, bruit filtré,
enveloppes ADSR programmées sur les `AudioParam`.

| Instrument | Technique |
|---|---|
| Piano | additif (5 harmoniques, décroissance par harmonique) |
| Rhodes | FM (modulateur ×2) + tine ×4 |
| Hammond | tirettes sinusoïdales + vibrato LFO |
| Orgue gospel | mixture saw + souffle filtré |
| Basse | saw + sub, enveloppe de filtre résonant |
| Lead / Pad / Cordes / Cuivres | multi-oscillateurs désaccordés + filtres (formants pour les cuivres) |
| Pluck / Guitare | Karplus-Strong simplifié / filtre à décroissance |
| Flûte / Marimba | sinus + souffle / partiels inharmoniques |
| Batterie (13 éléments) | oscillateurs à enveloppe de hauteur (kick, toms, djembé), bruit filtré (snare, clap, hats, shaker, crash) |

Les rampes exponentielles ne visent jamais 0 exactement (valeur plancher
`0.0001`) : c'est une contrainte réelle de l'API, vérifiée par les tests.

## 4 bis. Traitement hors temps réel — WSOLA

`timeStretch(ctx, buffer, ratio)` implémente un **WSOLA** (Waveform Similarity
Overlap-Add) réel, pas une approximation :

1. trames de 1024 échantillons, pas de synthèse `Ha = 512` (50 % de recouvrement),
   pas d'analyse `Hs = Ha / ratio` ;
2. pour chaque trame, recherche dans une fenêtre `±256` de l'offset qui maximise
   la corrélation avec le recouvrement déjà synthétisé (continuité de phase) ;
3. addition avec une fenêtre de Hann puis **normalisation du recouvrement**
   (COLA) pour éviter les ondulations d'amplitude ;
4. `pitchShift(ctx, buffer, demi-tons)` = étirement de `2^(n/12)` puis
   ré-échantillonnage interpolé → **hauteur modifiée, durée identique**.

Mesures des tests (sinusoïde 220 Hz, 1 s) : longueurs exactes (±0 %),
hauteur conservée à 0,4 %, octave +12 exacte, RMS constant, ~70 ms de calcul
pour 4 s d'audio (≈ 17× le temps réel). Limite assumée : au-delà de ±4× ou sur
des transitoires très denses, un phase vocoder serait supérieur (listé « en
développement »).

## 4 ter. Export MP3

L'encodeur `lamejs` (LGPL, voir `THIRD_PARTY.md`) est vendorisé et chargé par
une balise `<script>` classique ; il est donc absent du graphe de modules ES et
n'alourdit pas le démarrage. `encodeMp3(buffer, kbps)` convertit les flottants
en PCM 16 bits, encode par blocs de 1152 échantillons et renvoie un `Blob`
`audio/mpeg`. Le format MP3 n'acceptant que 32/44,1/48 kHz, un rendu demandé à
88,2 ou 96 kHz est automatiquement ramené à 44,1 kHz (l'interface l'indique).

## 5. Mesures

- **Niveau par piste** : `AnalyserNode` dédié après le pan.
- **LUFS momentané** : filtres de pondération K (highshelf +4 dB @ 1,5 kHz,
  high-pass 38 Hz) puis moyenne quadratique sur 400 ms →
  `−0,691 + 10·log10(meanSquare)`. C'est la formule LUFS-M de l'ITU-R BS.1770.
- **Crête** : maximum absolu du signal master (crête *échantillon* ; le true peak
  par sur-échantillonnage est listé comme partiel dans l'état des fonctions).
- **Spectre** : `getByteFrequencyData`, échelle logarithmique approximative à
  l'affichage.

## 6. Persistance

Format `.nova.json` (version 2) :

```json
{
  "version": 2, "name": "…", "bpm": 120, "timeSig": [4, 4],
  "lengthBeats": 64, "metronome": false,
  "loop": { "enabled": false, "start": 0, "end": 16 },
  "markers": [], "groups": [], "comments": [],
  "master": { "volume": 0.8, "ceiling": -1, "width": 100, "saturation": 0, "mastering": false },
  "tracks": [{ "id": "trk…", "instrument": "epiano", "automation": { "volume": [], "pan": [] },
               "clips": [{ "type": "audio", "audioData": "<WAV base64>", "offsetSec": 0 }] }]
}
```

- Les **clips audio** sont embarqués en WAV base64 (`serialize(project, true)`),
  ce qui rend le fichier autonome. À la réouverture, `hydrateAudio()` décode les
  buffers via `decodeAudioData`.
- L'**autosave** utilise `serialize(project, false)` (sans audio) pour rester dans
  les quotas du navigateur ; l'interface l'indique explicitement.
- Les **versions locales** conservent MIDI, mixage et mastering.
- **Undo/redo** : `cloneProject()` clone en profondeur sans dupliquer les buffers
  audio (références partagées) → 60 niveaux sans explosion mémoire.

## 7. NOVA AI

Moteur de règles déterministe (aucun appel réseau) :

1. `parseInstruction()` extrait genre, tonalité (FR/EN, bémols/dièses), mode
   (majeur, mineur, dorien, afro…), actions demandées, nombre de mesures,
   ambiance.
2. Génération : progressions par genre (14), mélodies contraintes à la gamme,
   basses alignées sur les accords, patterns de batterie (16 pas, swing),
   arpèges (up/down/updown), harmonisation diatonique, arrangement par sections.
3. `detectKey()` corrèle l'histogramme de hauteurs aux profils de Krumhansl
   (majeur/mineur) sur les 12 rotations.
4. **Cycle de validation** : la proposition est construite en données pures ;
   `Prévisualiser` applique et lance la boucle, `Accepter` conserve,
   `Annuler` retire les pistes créées. Aucune écriture sans action utilisateur.

## 8. Tests

`tests/mock-audio.mjs` implémente `AudioContext`, `OfflineAudioContext`, les
paramètres audio (avec validation stricte : NaN interdit, rampe exponentielle
vers 0 interdite) et les analyseurs. `tests/run.mjs` charge `index.html` dans
jsdom, lance `app.js`, puis exerce l'application comme un utilisateur :
transport, solo/mute, piano roll, step sequencer, undo, IA, mastering,
sound design, exports, persistance.

Limite assumée : jsdom ne produit pas de signal audio réel et ne rend pas de
pixels. La géométrie CSS et le rendu sonore final doivent être validés dans un
navigateur ; le mock garantit en revanche que le graphe est construit sans
valeurs interdites et que chaque action a un effet mesurable.

## 9. Vers la version native (Phase 10)

Le modèle de projet JSON et les algorithmes de génération sont volontairement
indépendants du navigateur. La version desktop (JUCE/C++, VST3/CLAP/AU,
ASIO/WASAPI/Core Audio/JACK) réutilisera ce format et portera les fonctions de
synthèse en DSP, avec un moteur de rendu hors thread graphique — la séparation
moteur/UI déjà en place est la condition de cette migration.
