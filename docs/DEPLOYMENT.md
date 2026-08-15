# Mettre Bande en ligne sur Cloudflare avec GitHub

Cette procédure utilise les offres gratuites de Workers, D1 et la tranche gratuite R2. R2 n’est toutefois pas un plafond dur : configure une alerte de budget et conserve la limite de 12 Mo par photo.

## 1. Créer et pousser le dépôt GitHub

```bash
git add .
git commit -m "Initial Bande MVP"
git branch -M main
git push -u origin main
```

Le dépôt de ce projet possède déjà un remote `origin`. Sur une copie sans remote, ajoute-le avant le `push` avec `git remote add origin https://github.com/TON-COMPTE/TON-DEPOT.git`.

Ne committe jamais `.dev.vars`, `.env` ou une vraie clé secrète.

## 2. Créer les services Cloudflare

```bash
npx wrangler login
npx wrangler d1 create bande-db --jurisdiction=eu
npx wrangler r2 bucket create bande-media --jurisdiction=eu
```

Copie l’identifiant `database_id` renvoyé par D1. Sa juridiction ne peut plus être changée ensuite.

## 3. Préparer Google OAuth

Dans Google Cloud Console, crée un client OAuth 2.0 « Application Web », puis ajoute :

- origine : `https://bande-app.TON-SOUS-DOMAINE.workers.dev` ;
- redirection : `https://bande-app.TON-SOUS-DOMAINE.workers.dev/api/auth/callback/google`.

Garde le Client ID et le Client Secret.

## 4. Préparer Resend, si nécessaire

Crée une clé API Resend et vérifie un domaine d’envoi. Sans Resend, Google fonctionne, mais les liens magiques et rappels e-mail sont indisponibles.

## 5. Premier déploiement

```bash
export CLOUDFLARE_D1_DATABASE_ID="ID_D1_COPIÉ"
export CLOUDFLARE_D1_DATABASE_NAME="bande-db"
export CLOUDFLARE_R2_BUCKET_NAME="bande-media"
npm run deploy
```

Le script construit l’application, applique les migrations D1 puis déploie le Worker. Note l’URL `workers.dev` affichée.

Dans Cloudflare Dashboard, ouvre `bande-app`, puis **Settings → Variables and Secrets**. Ajoute comme secrets runtime :

- `BETTER_AUTH_URL` : URL publique exacte, sans slash final ;
- `BETTER_AUTH_SECRET` : résultat d’un `openssl rand -base64 32` ;
- `DATA_ENCRYPTION_KEY` : résultat d’un autre `openssl rand -base64 32` ;
- `GOOGLE_CLIENT_ID` ;
- `GOOGLE_CLIENT_SECRET` ;
- `RESEND_API_KEY`, si utilisé ;
- `EMAIL_FROM`, par exemple `Bande <bonjour@ton-domaine.be>`.

Ne change plus `DATA_ENCRYPTION_KEY` sans procédure de rotation. Redéploie ensuite avec `npm run deploy`.

## 6. Auto-déploiement GitHub

Dans **Workers & Pages → bande-app → Settings → Builds → Connect repository** :

- branche de production : `main` ;
- build command : `npm run lint && npx tsc --noEmit` ;
- deploy command : `npm run deploy`.

Ajoute comme variables de build :

- `CLOUDFLARE_D1_DATABASE_ID` ;
- `CLOUDFLARE_D1_DATABASE_NAME=bande-db` ;
- `CLOUDFLARE_R2_BUCKET_NAME=bande-media`.

Les clés Google, Better Auth, Resend et AES sont des secrets runtime, pas des variables de build. Désactive les previews de branches au début pour qu’elles ne touchent pas la base de production.

Chaque push sur `main` passe aussi par GitHub Actions, puis Cloudflare applique les migrations et déploie.

## 7. Vérifications après mise en ligne

1. Teste Google sur `/connexion`.
2. Crée une soirée et ouvre le lien dans une fenêtre privée avec un second compte.
3. Vérifie approbation, chat, module, tâche, dépense et photo.
4. Renseigne un IBAN valide, puis teste le QR et la confirmation d’un remboursement après clôture.
5. Active une alerte de budget R2 basse.

Documentation officielle : [Workers Builds et GitHub](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/), [migrations D1](https://developers.cloudflare.com/d1/reference/migrations/), [localisation D1](https://developers.cloudflare.com/d1/configuration/data-location/), [tarification R2](https://developers.cloudflare.com/r2/pricing/) et [secrets Workers](https://developers.cloudflare.com/workers/configuration/secrets/).
