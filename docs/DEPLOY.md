# Déploiement continu

## Principe
Le site est **100 % statique** (HTML + modules ES). Aucun build n'est nécessaire :
le workflow `.github/workflows/deploy.yml` assemble `index.html`, `css/`, `js/`,
ajoute un `version.json` (commit, branche, date) puis publie l'artefact sur
GitHub Pages **à chaque push** sur `main` ou `arena/**`.

Le pied de page de l'application affiche la version réellement en ligne
(`en ligne : <commit> · <branche> · <date>`), pour vérifier d'un coup d'œil que
le déploiement correspond au dernier commit.

## Activation (une seule fois)
Le propriétaire du dépôt doit autoriser la publication :

1. Dépôt → **Settings** → **Pages**
2. **Build and deployment → Source** : `GitHub Actions`
3. Relancer le workflow (onglet **Actions**) ou pousser un commit.

URL publique : <https://vidcoder-bedos.github.io/Zik-Line/>

> Le jeton utilisé dans cet environnement n'a pas la permission « Pages »
> (`Resource not accessible by integration`, HTTP 403) : cette étape ne peut pas
> être automatisée depuis l'agent, elle relève d'une décision du propriétaire.

## Contrôles automatiques avant publication
- présence et taille des fichiers critiques (`index.html`, `css`, `js/*.js`) ;
- `node --check` sur les quatre modules ;
- artefact limité au strict nécessaire (pas de `node_modules`, pas de tests).

## Vérifier une publication
```bash
gh run list --limit 3
gh run watch <run-id> --exit-status
# puis dans le navigateur : footer « en ligne : <commit> » doit égaler `git rev-parse --short HEAD`
```

## Prévisualisation locale
`npm start` (ou `python3 serve.py`) sert l'application sur `http://localhost:8000`
avec des en-têtes `no-store`. L'aperçu intégré de l'environnement de travail
utilise le même serveur.
