# Déploiement — NOVA STUDIO ULTIMATE

Le site est **100 % statique** : HTML + modules ES, aucune fonction serveur,
aucune base de données, aucun secret. Il se déploie tel quel chez n'importe quel
hébergeur statique. Tout ce qui est publié est produit par **un seul script**,
utilisé à l'identique par GitHub Actions, Netlify, Vercel et Cloudflare :

```bash
npm run build:site        # → _site/  (index.html, css/, js/, version.json, _headers)
npm run package:deploy    # → deploy/nova-studio-ultimate.zip
```

L'artefact pèse **≈ 190 Ko** (archive ≈ 57 Ko). Le pied de page de l'application
affiche `en ligne : <commit> · <branche> · <date>` : on vérifie d'un coup d'œil
que le site public correspond bien au dernier commit.

---

## Option A — Netlify Drop (aucun compte au départ, 30 secondes)

1. Ouvrir <https://app.netlify.com/drop>
2. Glisser **le dossier `_site/`** (ou `deploy/nova-studio-ultimate.zip`)
3. Netlify renvoie immédiatement une URL `https://<nom>.netlify.app`

Mise à jour : re-glisser le nouveau build. Pour un lien permanent et un
déploiement automatique, passer à l'option B.

## Option B — Netlify connecté au dépôt (mise à jour automatique) ⭐

1. Netlify → **Add new site → Import an existing project → GitHub**
2. Choisir le dépôt **`VidCoder-Bedos/Zik-Line`**
3. Branche : `arena/01870d9d-zik-line` (ou `main` après fusion)
4. Netlify lit `netlify.toml` : build `node scripts/build-site.mjs`,
   publication `_site` — **ne rien changer**
5. `Deploy site`

Ensuite, **chaque `git push` republie le site** : c'est le déploiement continu
demandé. Netlify fournit en plus une URL de prévisualisation par branche.

## Option C — Vercel

1. <https://vercel.com/new> → importer `VidCoder-Bedos/Zik-Line`
2. `vercel.json` impose déjà `buildCommand` et `outputDirectory` (`_site`)
3. Framework preset : **Other** · branche : celle de votre choix
4. `Deploy`

Mise à jour : automatique à chaque push sur la branche connectée.
En ligne de commande (sur votre machine) : `npx vercel --prod`.

## Option D — Cloudflare Pages

1. <https://dash.cloudflare.com> → **Workers & Pages → Create → Pages**
2. **Connect to Git** → `VidCoder-Bedos/Zik-Line`
3. Build command : `node scripts/build-site.mjs`
   Build output directory : `_site`
4. `Save and Deploy` · (Direct Upload : glisser `_site/` ou le zip)

---

## Choisir entre les quatre

| | Mise à jour auto | Compte requis | Domaine perso | Remarque |
|---|---|---|---|---|
| A. Netlify Drop | manuelle (re-dépôt) | non au départ | après création du compte | le plus rapide pour tester |
| B. Netlify + Git | **oui, à chaque push** | oui (GitHub) | oui | recommandé |
| C. Vercel + Git | **oui, à chaque push** | oui (GitHub) | oui | `vercel.json` prêt |
| D. Cloudflare Pages | **oui, à chaque push** | oui (GitHub) | oui | offres gratuites généreuses |

## Ce que l'hébergeur doit servir correctement

- **Modules ES** : `Content-Type: text/javascript` pour `js/*.js` (assuré par
  `_headers`, `netlify.toml` et `vercel.json`, et par le serveur local `serve.py`).
  Un `text/plain` fait échouer le chargement avec `Failed to load module script`.
- **Pas de cache** : `Cache-Control: no-store`, sinon un ancien `app.js` reste
  servi après un déploiement.
- **HTTPS** : obligatoire pour le microphone (`getUserMedia`). Les quatre options
  le fournissent par défaut.
- Aucun rewrite SPA nécessaire : l'application est mono-page, sans routeur.

## Vérifier un déploiement

```bash
# 1. le site répond
curl -sI https://<votre-url>/ | head -5
# 2. les modules ont le bon type
curl -sI https://<votre-url>/js/app.js | grep -i content-type
# 3. la version publiée correspond au dernier commit
curl -s https://<votre-url>/version.json
git rev-parse --short HEAD
# 4. dans le navigateur : footer « en ligne : <commit> »
```

## Prévisualisation locale (aucune dépendance)

```bash
npm start          # python3 serve.py → http://localhost:8000 (en-têtes no-store)
```

## GitHub Pages (option alternative, désactivée par défaut)

Le workflow `.github/workflows/deploy.yml` publie sur GitHub Pages à chaque push
**si** Pages est activé par le propriétaire du dépôt (*Settings → Pages → Source =
GitHub Actions*). Sans cette activation, le workflow reste vert et la publication
est simplement ignorée — il ne bloque rien.

> Le jeton utilisé par l'agent n'a pas la permission « Pages »
> (`Resource not accessible by integration`, HTTP 403) : cette activation relève
> d'une décision du propriétaire du dépôt.
