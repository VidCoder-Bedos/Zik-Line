# NOVA STUDIO ULTIMATE — Feuille de route et état réel

Légende : ✅ opérationnel et testé · ◐ partiel · ⏳ en développement

## Phase 1 — Architecture et moteur audio ✅
- [x] Moteur indépendant de l'UI, scheduler à look-ahead
- [x] Synthèse partagée temps réel / hors-ligne (export fidèle)
- [x] Chaîne par piste : HP, EQ 3 bandes, compresseur, gain, pan, sends
- [x] Bus d'effets partagés (réverb à convolution, delay synchronisé)
- [x] Bus master : saturation, largeur M/S, limiteur, bypass A/B
- [x] Mesures : niveau par piste, crête, LUFS-M (pondération K), spectre
- [x] Gestion des sources planifiées : `Stop` coupe tout réellement

## Phase 2 — Interface et environnement multipiste ✅
- [x] 9 espaces de travail (Production, Composition, Enregistrement, Mixage,
      Mastering, Sound Design, NOVA AI, Collaboration, Aide)
- [x] Timeline avec entêtes (M/S/armement/mètre), clips déplaçables et étirables,
      mini-aperçu des notes / formes d'onde
- [x] Règle : clic = position, `Maj+glisser` = boucle, `Alt+clic` = marqueur
- [x] Inspecteur complet, zoom horizontal, snap, undo/redo, autosave
- [ ] Zoom vertical et hauteur de piste variable ⏳
- [ ] Fenêtres détachables et espaces de travail configurables ⏳

## Phase 3 — Composition MIDI et instruments ✅
- [x] Piano Roll canvas (grille, vélocité, surlignage de gamme, édition directe)
- [x] Step sequencer 16 pas × 8 lanes écrivant un clip batterie réel
- [x] Quantification avec force, humanisation, transposition, harmonisation
- [x] Arpèges (up/down/updown), détection de tonalité (Krumhansl)
- [x] 15 instruments synthétisés + batterie 13 éléments
- [x] Clavier virtuel (A–K) et capture MIDI
- [ ] Éditeur de partitions, reconnaissance d'accords ⏳
- [ ] Matrice de modulation, synthèse granulaire ⏳

## Phase 4 — Enregistrement et édition audio ✅ (partiel)
- [x] Enregistrement micro (getUserMedia + MediaRecorder + décodage)
- [x] Monitoring avec gain, liste des prises, écoute individuelle
- [x] Enregistrement MIDI du clavier vers un clip
- [x] Édition non destructive : déplacement, étirement, duplication, suppression
- [x] Audio embarqué dans le fichier projet (aucune perte à la réouverture)
- [ ] Comping multi-prises automatisé, punch-in, enregistrement en boucle ⏳
- [ ] Correction vocale (pitch/timing) et édition des respirations ⏳

## Phase 5 — Mixage et effets ✅ (partiel)
- [x] Console complète par piste : fader, pan, EQ, comp, sends, M/S, mètres
- [x] Bus de groupes réels (routage, gain, mute), bus master
- [x] 9 presets de chaîne (voix gospel/rap/pop/R&B, batterie, basse, keys, pad, lead)
- [x] Automatisation volume et panoramique
- [ ] Insertion d'effets par slot, sidechain, bus imbriqués, routage libre ⏳
- [ ] Automation de tous les paramètres et CC MIDI ⏳

## Phase 6 — Mastering ✅
- [x] Analyse spectrale, LUFS-M, crête, rapport d'analyse de mixage
- [x] Chaîne non destructive : saturation, largeur M/S, limiteur, plafond
- [x] A/B instantané, suggestion NOVA par genre et cible (streaming/club/podcast/hifi)
- [x] Export 16/24/32 bits float, 44,1 à 96 kHz, stems, MP3
- [ ] Compression multibande, EQ dynamique, référencement entre morceaux ⏳
- [x] **Export MP3** 128–320 kb/s (encodeur vendorisé) — vérifié par test
- [ ] True Peak (sur-échantillonnage), export FLAC/OGG ⏳

## Phase 7 — NOVA AI ✅ (local)
- [x] Interprétation FR/EN (genre, tonalité, mode, actions, mesures, ambiance)
- [x] Progressions 14 genres, mélodies, basses, rythmes, arpèges, harmonisation
- [x] Arrangement par sections, paroles par gabarits, analyse de mixage
- [x] Suggestion de mastering, détection de tonalité
- [x] Cycle proposition → prévisualisation → acceptation / annulation
- [ ] Séparation de sources, transcription audio→MIDI, correction vocale ⏳
- [ ] Assistant conversationnel multi-tours connecté à l'historique ⏳

## Phase 8 — Sound Design et sampling ✅ (partiel)
- [x] Éditeur d'échantillon : normalisation, inversion, rognage, fondus, gain
- [x] Transposition par ré-échantillonnage, détection de transitoires
- [x] Application au clip, export WAV 24 bits
- [x] **Time-stretch WSOLA** (0,25×–4×) à hauteur constante — vérifié par tests
- [x] **Transposition ±12 demi-tons à durée constante** — vérifié par tests
- [ ] Phase vocoder (qualité studio sur grands étirements) ⏳
- [ ] Synthèse granulaire, découpage automatique par transitoires, banques ⏳

## Phase 9 — Cloud et collaboration ◐
- [x] Commentaires horodatés, versions locales, export de projet partageable
- [ ] Backend temps réel, synchronisation de fichiers, permissions ⏳
- [ ] Historique de modifications distant, partage de presets ⏳

## Phase 10 — Optimisation, tests et distribution ◐
- [x] Suite d'intégration headless (38 tests) avec mock audio strict
- [x] Séparation moteur/UI, scheduler sans allocation dans la boucle
- [x] Documentation technique et guide utilisateur
- [ ] Version native JUCE/C++ (VST3/CLAP/AU, ASIO/WASAPI/Core Audio) ⏳
- [ ] Profilage CPU/mémoire sur projets volumineux, build signés Windows/macOS ⏳

## Règle d'honnêteté
Toute ligne non cochée est **visible dans l'onglet Aide / État** de
l'application. Aucun élément d'interface ne prétend faire ce qu'il ne fait pas.
