# 8BRNS Ambassadeurs

L'app des ambassadeurs 8BRNS. Chaque ambassadeur a son code promo. Chaque vente faite avec ce code lui rapporte des points, en direct. Avec ces points, il commande les vêtements de son choix.

- **Côté ambassadeur** (mobile, s'installe sur l'écran d'accueil, notifications à chaque vente) : points en direct, grands et petits défis, classement, boutique payée en points avec livraison offerte en point relais, événements (candidater ou proposer), parrainage, profil.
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
   Dans le modèle **Magic Link**, ajoutez aussi le code de connexion (8 chiffres par défaut chez Supabase), bien visible : `{{ .Token }}`. C'est la méthode de connexion principale (le code se tape dans l'app, il ne dépend pas du lien). Dans **Invite user**, ajoutez : « Tu peux aussi te connecter sur {{ .SiteURL }}/connexion avec ton e-mail. »
   (pour **Invite user**, mettez `type=invite`). Traduisez les textes en français si vous le souhaitez.
5. **Important :** l'envoi d'e-mails intégré de Supabase est limité à quelques e-mails par heure. Branchez votre propre service d'envoi dans **Authentication > Emails > SMTP Settings** (Brevo, Resend ou autre).
6. Récupérez dans **Project Settings > API** : l'URL du projet, la clé `anon` et la clé `service_role`.

### 2. Shopify

Depuis 2026, les apps se créent dans le **Dev Dashboard** de Shopify (dev.shopify.com), et non plus dans l'admin de la boutique.

1. Dans le Dev Dashboard : **Create app** > **Start from Dev Dashboard**, nommez-la « Ambassadeurs ».
2. Dans la version de l'app, cochez ces accès (scopes) : `read_products`, `read_discounts`, `write_discounts`, `read_orders`, `read_all_orders` (historique complet, utile pour importer les codes existants), `read_draft_orders`, `write_draft_orders`. Publiez la version.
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

### 5. Notifications sur téléphone

Générez une paire de clés une seule fois avec `npx web-push generate-vapid-keys`. Copiez-les dans `NEXT_PUBLIC_VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` sur Vercel, puis exécutez aussi `supabase/migrations/0002_notifications.sql` , `supabase/migrations/0003_candidature.sql` , `supabase/migrations/0004_import_shopify.sql` et `supabase/migrations/0005_agenda_team.sql` (agenda des compétitions de la team) et `supabase/migrations/0006_ventes_du_mois.sql`, `supabase/migrations/0007_fiche_ambassadeur.sql` et `supabase/migrations/0008_invitation_email.sql` (invitation par e-mail) dans Supabase (SQL Editor).

### 6. Page publique sur Shopify

Dans Shopify : **Boutique en ligne > Pages > Ajouter une page** « Devenir ambassadeur ». Ajoutez un bouton qui pointe vers `https://VOTRE-APP/devenir-ambassadeur`. Ajoutez ensuite la page au menu ou au pied de page.

### 7. Premier test

1. Connectez-vous sur `/connexion` avec un e-mail listé dans `ADMIN_EMAILS` : vous arrivez sur `/admin`.
2. Dans **Candidatures**, créez un lien d'invitation et ouvrez-le sur votre téléphone. Remplissez le formulaire.
3. Acceptez la candidature. Le code est créé sur Shopify, le bon de 100 € est crédité et l'e-mail de connexion part.
4. Passez une commande test avec le code : la vente et les points apparaissent en direct dans l'app.

## App mobile

L'app s'installe sur l'écran d'accueil, comme une vraie app, avec l'icône 8BRNS :
- **iPhone** : ouvrir le lien dans Safari, puis Partager > Sur l'écran d'accueil.
- **Android** : un bouton « Ajouter à l'écran d'accueil » s'affiche dans l'app.

Une fois installée, l'ambassadeur peut activer les notifications. Il est alors prévenu à chaque vente, défi réussi, changement de niveau, sélection pour un événement et bonus de parrainage. Sur iPhone, les notifications ne marchent que dans l'app installée (iOS 16.4 ou plus récent).

Les icônes `public/icon-*.png` et `apple-touch-icon.png` sont provisoires : remplacez-les par le logo 8BRNS, aux mêmes tailles.

**Publication dans l'App Store et le Play Store (plus tard)** : la même app peut être emballée avec Capacitor. Il faudra un compte Apple Developer (99 $/an) et un compte Google Play (25 $ une fois), puis passer la relecture d'Apple et de Google.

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

## E-mails de bienvenue et de refus (Brevo)
Les e-mails complets de bienvenue (acceptation) et de refus passent par l'API Brevo.
Variable Vercel : `BREVO_API_KEY` (Brevo › SMTP & API › Clés API). Sans cette clé, l'app envoie l'invitation Supabase simple et aucun e-mail de refus.
