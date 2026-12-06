# NOVA STUDIO ULTIMATE — Guide utilisateur

## Premier lancement
Le projet de démonstration (afrobeat, 4 pistes) est chargé. Appuyez sur
`Espace` : la batterie, la basse, le Rhodes et la flûte doivent s'entendre.
Le navigateur exige un geste utilisateur avant de démarrer l'audio : le premier
clic sur la page débloque le moteur.

## Production
- **Ajouter une piste** : choisissez un instrument puis `+ Piste MIDI`, ou
  `+ Piste Audio` pour une piste d'enregistrement.
- **Créer un clip** : double-cliquez dans la lane. Le clip se déplace par
  glisser ; le bord droit l'étire ; `Suppr` le supprime.
- **Boucle** : `Maj+glisser` sur la règle définit la région, `↻` l'active.
- **Marqueurs** : `Alt+clic` sur la règle (ou le bouton `⚑`), double-clic sur un
  marqueur pour le retirer.
- **Inspecteur** : instrument, volume, pan, EQ 3 bandes, compression, sends,
  armement/mute/solo, bus de groupe, presets de chaîne, automatisation.
- **Bus de groupe** : `＋` crée un bus, choisissez-le dans « Bus de groupe ». Le
  fader du bus apparaît à la fin du mixer et agit sur toutes ses pistes.

## Composition
- Piano Roll : cliquez pour ajouter une note, recliquez dessus pour l'effacer.
  La bande dorée en bas règle la vélocité (glisser verticalement).
- Gamme et tonalité colorent les degrés ; `Détecter tonalité` les déduit du projet.
- `Quantifier` (avec la force réglable), `Humaniser`, `+1/−1`, `Harmoniser`,
  `Arpège` s'appliquent au clip MIDI sélectionné.
- Step sequencer : cliquez les pas, puis `Écrire dans le clip sélectionné`
  (la piste doit être une piste batterie — `+ Piste batterie` en crée une).

## Enregistrement
1. `Autoriser le microphone`.
2. Choisissez la piste cible et le gain d'entrée (monitoring au casque
   uniquement, pour éviter le larsen).
3. `● Enregistrer une prise` : la prise est décodée et placée sur la piste.
4. Capture MIDI : lancez la lecture, `● Capturer le clavier`, jouez A–K.

## Mixage
Chaque tranche propose fader, pan, EQ bas/médium/aigu, compression, envois
réverb et delay, mute/solo et un mètre temps réel. Le bus master affiche LUFS-M
et crête. Les envois alimentent des bus d'effets partagés.

## Mastering
1. `Analyser le mix` pour les observations de NOVA.
2. `Suggestion NOVA` propose plafond/largeur/saturation selon le genre et la cible.
3. `Activer la chaîne` applique le traitement sur le bus master (non destructif).
4. `A/B` coupe instantanément la chaîne pour comparer.
5. Export : fréquence et résolution puis `Export WAV master`, `Stems`, ou
   `Export MP3` (128 à 320 kb/s ; le MP3 est limité à 44,1/48 kHz, l'interface
   le précise si vous avez choisi 88,2/96 kHz).

> Le mastering n'est jamais appliqué automatiquement.

## Sound Design
Chargez un échantillon ou sélectionnez un clip audio puis `Depuis le clip audio
sélectionné`. Les traitements agissent sur le buffer : normaliser, inverser,
rogner le silence, fondu, gain, transposer (+12 par ré-échantillonnage : la
durée change, c'est indiqué), détecter les transitoires. Deux traitements de haute qualité sont disponibles : **étirement
WSOLA** (0,25× à 4×, la hauteur ne bouge pas) et **transposition de −12 à +12
demi-tons à durée constante**. `Appliquer au clip`
remplace la région (Ctrl+Z pour revenir). `Exporter l'échantillon` produit un WAV.

## NOVA AI
Exemples d'instructions :
- « crée une progression gospel en Do majeur avec batterie et basse, 8 mesures »
- « arpège amapiano en La mineur »
- « ambiance cinématographique avec cordes et arrangement »
- « analyse mon mixage »
- « paroles gospel sur l'espoir »

`Proposer` n'ajoute rien : la carte décrit les notes prévues. `Prévisualiser`
applique et lance la boucle, `Accepter` conserve, `Annuler` retire les pistes.

## Collaboration
Commentaires horodatés à la position de lecture, versions locales (MIDI, mixage,
mastering), export d'un projet partageable. La synchronisation cloud est en
développement et signalée comme telle.

## Sauvegarde
`Ctrl+S` télécharge un `.nova.json` **avec les prises audio** (fichier autonome).
L'autosave (15 s) conserve le MIDI, le mixage et les prises *sauf* l'audio, pour
respecter les quotas du navigateur : le bouton `Restaurer` du pied de page le
précise. Les exports WAV/MIDI n'altèrent jamais le projet.
