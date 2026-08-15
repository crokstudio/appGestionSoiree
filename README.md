# Bande

Bande est une application mobile-first privée pour organiser une soirée sans multiplier les conversations : invitations, approbation des participants, chat, modules libres, checklist, galerie éphémère et comptes partagés.

## Fonctionnalités du MVP

- Connexion Google ou lien magique par e-mail avec Better Auth.
- Profil avec avatar R2, nom, adresse et IBAN chiffrés en AES-GCM.
- Soirées à durée définie, lien partageable, accès direct ou validation par l’organisateur.
- Espaces personnalisables à partir des modèles voitures, à amener, couchages et sondage libre.
- Chat actualisé toutes les trois secondes, tâches partagées et galerie privée R2.
- Dépenses en centimes avec répartition égale, exacte, par parts ou pourcentages.
- Dettes persistantes après la suppression de la soirée, QR EPC/SEPA, rappel limité à 72 h et confirmation du remboursement.
- Purge Cloudflare Cron du chat, des modules, tâches, membres, photos et dépenses détaillées ; le livre minimal des dettes reste jusqu’au règlement.

## Architecture

- Vinext / React 19 pour l’interface et les routes API.
- Cloudflare Workers pour l’exécution, D1 pour les données et R2 privé pour les images.
- Drizzle pour le schéma et les migrations.
- Better Auth pour Google OAuth et les liens magiques.
- Resend, facultatif, pour les liens magiques et rappels e-mail.

Le livre financier est volontairement indépendant de la soirée : supprimer une soirée ne supprime jamais une dette ouverte.

## Lancer localement

Pré-requis : Node.js 22.13 ou plus récent.

```bash
npm install
cp .dev.vars.example .dev.vars
```

Génère deux secrets avec `openssl rand -base64 32`. Place le premier dans `BETTER_AUTH_SECRET` et le second dans `DATA_ENCRYPTION_KEY`, puis :

```bash
npm run db:migrate:local
npm run dev
```

- Application : `http://localhost:3000`
- Démo sans authentification : `http://localhost:3000/?demo=1`
- L’e-mail nécessite Resend ; Google nécessite un client OAuth local.

## Vérifier

```bash
npm run lint
npx tsc --noEmit
npm test
```

Le guide complet de mise en ligne est dans [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
