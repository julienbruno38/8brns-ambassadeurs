# 8BRNS Ambassadeurs

L'app des ambassadeurs 8BRNS. Chaque ambassadeur a son code promo. Chaque vente faite avec ce code lui rapporte des points, en direct. Avec ces points, il commande les vêtements de son choix.

- **Côté ambassadeur** (mobile, s'installe comme une app) : points en direct, grands et petits défis, classement, boutique payée en points avec livraison offerte en point relais, événements (candidater ou proposer), parrainage, profil.
- **Côté marque** (`/admin`) : tableau de bord et rentabilité de chaque ambassadeur, liens d'invitation, candidatures, événements et propositions, défis et preuves à valider, réglages des points et ajustements manuels.

Technique : Next.js 15, Supabase (base de données, connexion par e-mail, temps réel), API Admin de Shopify, hébergement Vercel.

## Règles par défaut (modifiables dans /admin/reglages)

| Règle | Valeur |
| --- | --- |
| Taux Bronze / Argent / Or | 8 % / 10 % / 12 % des ventes |
| Seuils des niveaux | Argent dès 1 000 €, Or dès 5 000 € de ventes cumulées |
| Valeur des points | 10 points = 1 € |
| Bon de bienvenue | 1 000 points (100 €), crédité à l'acceptation |
| Remise clients | -10 % avec le code |
| Points en attente | 30 jours (délai de retour), puis disponibles |
| Parrainage | 500 points quand le filleul atteint 10 ventes |

## Mise en ligne (environ 30 minutes)

### 1. Supabase

1. Créez un projet sur supabase.com, ou utilisez un projet existant.
2. Ouvrez **SQL Editor**, collez le contenu de `supabase/migrations/0001_init.sql` et lancez-le. Il crée les tables, la sécurité et les 15 défis de lancement.
3. Dans **Authentication > URL Configuration** :
   - Site URL : l'adresse de l'app, par exemple `https://ambassadeurs-8brns.vercel.app`.
   - Redirect URLs : ajoutez `https://ambassadeurs-8brns.vercel.app/**`.
4. Dans **Authentication > Emails > Templates**, remplacez le lien des modèles **Magic Link** et **Invite user** par :
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   (pour **Invite user**, mettez `type=invite`). Traduisez les textes en français si vous le souhaitez.
5. **Important :** l'envoi d'e-mails intégré de Supabase est limité à quelques e-mails par heure. Branchez votre propre service d'envoi dans **Authentication > Emails > SMTP Settings** (Brevo, Resend ou autre).
6. Récupérez dans **Project Settings > API** : l'URL du projet, la clé `anon` et la clé `service_role`.

### 2. Shopify

Depuis 2026, les apps se créent dans le **Dev Dashboard** de Shopify (dev.shopify.com), et non plus dans l'admin de la boutique.

1. Dans le Dev Dashboard : **Create app** > **Start from Dev Dashboard**, nommez-la « Ambassadeurs ».
2. Dans la version de l'app, cochez ces accès (scopes) : `read_products`, `read_discounts`, `write_discounts`, `read_orders`, `read_draft_orders`, `write_draft_orders`. Publiez la version.
3. Installez l'app sur la boutique 8BRNS.
4. Dans **Settings** de l'app, copiez le **Client ID** et le **Client secret**.

Si vous avez déjà une ancienne app personnalisée créée dans l'admin, son jeton `shpat_...` fonctionne aussi : mettez-le dans `SHOPIFY_ADMIN_TOKEN`.

### 3. Vercel

1. Importez ce dépôt GitHub dans Vercel.
2. Ajoutez les variables d'environnement de `.env.example` :
   - `NEXT_PUBLIC_SITE_URL` : l'adresse de l'app.
   - Les 3 clés Supabase.
   - `SHOPIFY_STORE_DOMAIN` (ex. `8brns.myshopify.com`), `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`.
   - `NEXT_PUBLIC_SHOP_URL` : l'adresse du site, par exemple `https://8brns.fr`.
   - `ADMIN_EMAILS` : vos e-mails d'accès au back-office, séparés par des virgules.
   - `CRON_SECRET` : une longue phrase au hasard.
3. Déployez. La tâche quotidienne qui libère les points en attente est déjà prévue dans `vercel.json`.

### 4. Brancher les ventes en direct

Sur votre ordinateur, dans le dossier du projet, avec un fichier `.env.local` rempli :

```
node --env-file=.env.local scripts/creer-webhooks.mjs https://ambassadeurs-8brns.vercel.app
```

Ce script crée 3 webhooks : commande payée, remboursement et annulation. Chaque vente avec un code ambassadeur arrive alors dans l'app en quelques secondes.

### 5. Page publique sur Shopify

Dans Shopify : **Boutique en ligne > Pages > Ajouter une page** « Devenir ambassadeur ». Ajoutez un bouton qui pointe vers `https://VOTRE-APP/devenir-ambassadeur`. Ajoutez ensuite la page au menu ou au pied de page.

### 6. Premier test

1. Connectez-vous sur `/connexion` avec un e-mail listé dans `ADMIN_EMAILS` : vous arrivez sur `/admin`.
2. Dans **Candidatures**, créez un lien d'invitation et ouvrez-le sur votre téléphone. Remplissez le formulaire.
3. Acceptez la candidature. Le code est créé sur Shopify, le bon de 100 € est crédité et l'e-mail de connexion part.
4. Passez une commande test avec le code : la vente et les points apparaissent en direct dans l'app.

## Fonctionnement

- **Ventes** : webhook `orders/paid`. Les points sont calculés sur le montant payé après remise, hors livraison, au taux du niveau du moment. Ils restent « en attente » 30 jours.
- **Remboursements** : les points sont retirés au prorata. Une commande annulée annule tous ses points.
- **Commandes en points** : l'app crée une commande Shopify réglée à 100 % en points, avec la livraison offerte en point relais. Ces commandes sont marquées `ambassadeur` et `paye-en-points`. Elles ne rapportent pas de points.
- **Défis** : les défis de ventes se valident tout seuls. Les défis « avec preuve » sont validés par la marque dans `/admin/defis`. Les défis hebdomadaires et mensuels repartent à zéro à chaque période.
- **Classement** : nombre de ventes et points, jamais d'euros. Remis à zéro chaque mois, avec aussi une vue « depuis le début ».
- **Pause** : un ambassadeur mis en pause ne gagne plus de points. Son code reste valable pour les clients : désactivez-le dans Shopify si besoin.

## Développement local

```
npm install
cp .env.example .env.local   # puis remplir
npm run dev
```
