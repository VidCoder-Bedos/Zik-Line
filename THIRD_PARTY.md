# Composants tiers

## lamejs 1.2.1 — encodeur MP3

- **Fichier** : `js/vendor/lame.min.js` (bundle navigateur, non modifié)
- **Licence** : LGPL-3.0 — texte intégral dans `js/vendor/lamejs.LICENSE.txt`
- **Source** : <https://github.com/zhuker/lamejs> (portage JavaScript de LAME)
- **Usage dans NOVA STUDIO ULTIMATE** : export MP3 à la demande de l'utilisateur
  (128 à 320 kb/s, 44,1 ou 48 kHz). Le fichier est chargé par une balise
  `<script>` classique, sans build ni bundler ; le code source original reste
  disponible et remplaçable (exigence LGPL).
- **Aucune modification** n'a été apportée au fichier.

Tout le reste du projet (moteur audio, synthèse, séquenceur, mastering, IA,
interface) est écrit pour ce dépôt et ne dépend d'aucune bibliothèque à
l'exécution, hormis cet encodeur optionnel.
