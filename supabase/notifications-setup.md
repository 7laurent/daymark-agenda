# Activer les rappels de Daymark

Les fichiers préparent le service. Les notifications hors de l’application nécessitent encore la configuration du serveur et une publication HTTPS.

## Supabase

1. Dans le SQL Editor, exécuter `schema.sql`, puis `push.sql`. Pour les photos, exécuter aussi `profile-storage.sql`.
2. Installer la CLI Supabase et se connecter avec `supabase login`.
3. Générer une paire VAPID avec `npx web-push generate-vapid-keys`. Garder la clé privée secrète. Inscrire uniquement la clé publique dans `DAYMARK_VAPID_PUBLIC_KEY` dans `updates.js`.
4. Créer un secret aléatoire long pour le serveur. Dans les secrets des Edge Functions, définir `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (une adresse `mailto:` de contact) et `DAYMARK_CRON_SECRET`. Ne jamais placer la clé privée ni ce dernier secret dans le site ou Git.
5. Depuis le dossier du projet, déployer avec `supabase functions deploy daymark-push --project-ref ztvbjdpftsxanqtjbfix --no-verify-jwt`. La fonction vérifie son propre secret dans l’en-tête.
6. Créer dans Supabase Vault un secret nommé `daymark_cron_secret` avec la même valeur que `DAYMARK_CRON_SECRET`. Exécuter ensuite `push-cron.sql` dans le SQL Editor.
7. Publier le site HTTPS. Dans Daymark, ouvrir Paramètres, puis Préférences et activer les notifications sur chaque appareil. Sur iPhone, ajouter d’abord le site à l’écran d’accueil depuis Safari et ouvrir cette icône.

## Fonctionnement

Le serveur vérifie les tâches chaque minute. Après une notification de début, il envoie un nouveau rappel au moins huit minutes après le dernier envoi réussi tant que le début n’est pas confirmé, pendant 24 heures au maximum. La réception dépend du réseau et du système. À la confirmation d’un début tardif, la durée de la tâche et les intervalles avec les tâches suivantes non démarrées sont conservés par décalage de leur horaire.

Les sons de notification hors de Daymark sont contrôlés par le téléphone. Le navigateur ne donne pas accès aux sons installés ni aux vibrations système personnalisées, particulièrement sur iPhone. Les tonalités proposées dans Daymark concernent l’application ouverte. Spotify ne peut pas servir de son système de notification. Les options de vibration au premier plan dépendent du navigateur.

Le stockage des photos est privé. Le bouton de sélection affiche un aperçu, puis enregistre une image de 2 Mo maximum dans le bucket `avatars`. Si l’envoi échoue, vérifier que `profile-storage.sql` a été exécuté.
