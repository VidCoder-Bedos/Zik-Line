# Journal des modifications

## v1.2.0 — export MP3 réel

### Ajouté
- Encodeur MP3 **lamejs 1.2.1** vendorisé (`js/vendor/lame.min.js`, LGPL,
  attribution dans `THIRD_PARTY.md`), chargé hors du graphe de modules.
- `encodeMp3()` : conversion flottant → PCM 16 bits, blocs de 1152, `Blob`
  `audio/mpeg` ; débit 128/192/256/320 kb/s.
- Bouton **Export MP3** dans Mastering, avec repli automatique à 44,1 kHz pour
  les projets rendus en 88,2/96 kHz (limite du format).
- Test d'intégration : flux MP3 non vide avec sync MPEG valide (798 Ko pour le
  projet de démonstration).

### Documentation
`THIRD_PARTY.md`, README (formats), ARCHITECTURE (export MP3), ROADMAP, guide.

## v1.1.0 — étirement temporel WSOLA et transposition à durée constante

### Ajouté
- `timeStretch()` : WSOLA réel (recherche de similarité de forme d'onde,
  fenêtre de Hann, normalisation COLA), ratio 0,25× à 4× sans changer la hauteur.
- `pitchShift()` : transposition ±12 demi-tons **à durée constante**
  (étirement + ré-échantillonnage interpolé).
- Interface Sound Design : réglages « Étirement » et « Transposition » avec
  rapport de calcul, application au clip et export.
- 4 nouveaux tests de DSP : longueur, hauteur (ZCR), amplitude, durée.

### Mesures
Sinusoïde 220 Hz : ×2 → 88 200 échantillons exactement, 220,0 Hz conservés ;
+12 demi-tons → 440,0 Hz, longueur identique ; ~70 ms de calcul pour 4 s d'audio.

### Documentation
ARCHITECTURE (algorithme détaillé), ROADMAP (Phase 8), README, guide utilisateur.

## v1.0.0 — moteur audio vérifié, bus de groupes, audio persistant

### Corrigé
- **Batterie silencieuse** : `playNote` ignorait l'instrument `drum`. La batterie
  passe désormais par `synthDrum` (13 éléments), y compris à l'export.
- **Export WAV infidèle** : le rendu hors-ligne utilisait un oscillateur unique
  par note et oubliait la batterie, les EQ, la compression et les sends. Le rendu
  réutilise maintenant les mêmes fonctions de synthèse et la même chaîne de
  pistes que la lecture.
- **Stop inefficace** : les oscillateurs planifiés n'étaient pas suivis et
  continuaient à sonner. Toutes les sources sont référencées et coupées.
- **Solo ignoré** : le solo ne filtrait pas les événements ; mute et solo sont
  appliqués à la construction du graphe.
- **Chaîne de mastering factice** : les réglages n'étaient mémorisés sans
  traitement. Saturation tanh, largeur mid/side, limiteur et A/B agissent
  réellement sur le bus master.
- **Step sequencer décoratif** : il ne modifiait que des classes CSS. Il édite
  maintenant un pattern et écrit de vraies notes dans le clip batterie.
- **Audio perdu à la sauvegarde** : les prises sont embarquées en WAV base64 et
  restaurées au chargement du projet.
- Rampe exponentielle vers 0, valeurs NaN, canvas de piano roll non synchronisé,
  IDs manquants, `prompt` global, défilement des entêtes de pistes.

### Ajouté
- Bus de groupes avec routage réel (lecture et export), faders dans le mixer.
- 9 presets de chaîne (voix gospel/rap/pop/R&B, batterie, basse, keys, pad, lead).
- Marquages de boucle (`Maj+glisser` sur la règle) et marqueurs (`Alt+clic`).
- Automatisation volume/pan par points.
- LUFS-M réel (pondération K) et mesure de crête.
- Export stems, WAV 16/24/32 bits, 44,1–96 kHz, MIDI type 1 avec tempo,
  signatures et marqueurs, import MIDI type 0/1.
- Sound design : normalisation, inversion, rognage, fondus, gain, transposition,
  détection de transitoires, export d'échantillon.
- NOVA AI : 14 genres, détection de tonalité, harmonisation, arpèges,
  arrangement par sections, paroles, suggestion de mastering, cycle
  proposition → prévisualisation → acceptation/annulation.
- Commentaires horodatés, versions locales, export de projet partageable.
- Suite de tests headless : 38 tests d'intégration, mock Web Audio strict.
- Documentation : architecture, feuille de route, guide utilisateur.

## v0.1.0 — premier prototype
- Interface, modèle de projet, premiers instruments, import/export MIDI, IA locale.
