# NOVA STUDIO ULTIMATE — Create Without Limits

Station de production musicale nouvelle génération (web, moteur audio natif).

## Lancer
```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```
(Aucune dépendance à installer — tout est en JavaScript natif + Web Audio API.)

## Fonctionnalités opérationnelles
- Multipiste MIDI + audio, timeline avec clips déplaçables, zoom, métronome
- Piano Roll, step sequencer, clavier virtuel (A–K), quantification, humanisation
- 12 instruments synthétisés (piano, orgue, basse, lead, pad, cordes, guitare, flûte, batterie…)
- Mixage par piste : volume, pan, EQ 3 bandes, compression, réverbération, delay
- Enregistrement micro réel, export WAV (rendu hors-ligne) et MIDI
- NOVA AI : génération de progressions/mélodies/basses/rythmes (gospel, afrobeat, hip-hop, EDM, jazz, R&B, reggae) avec prévisualisation/acceptation/annulation
- Mastering : spectre temps réel, analyse de mix, chaîne non destructive
- Sauvegarde locale + fichier projet `.nova.json`

## En développement (non simulé)
VST3/CLAP/AU, séparation de sources IA, collaboration cloud, time-stretch pro — voir `docs/ROADMAP.md`.
