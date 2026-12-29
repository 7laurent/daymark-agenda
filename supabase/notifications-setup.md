# Notifications Daymark

Le site doit être publié en HTTPS. Chaque utilisateur active les notifications dans Paramètres, puis Préférences, sur chaque appareil.

## Configuration du serveur

1. Exécuter `schema.sql`, `profile-storage.sql` et `push.sql` dans Supabase si ces éléments ne sont pas encore installés.
2. Déployer `daymark-push` avec la vérification JWT désactivée pour cette fonction uniquement. Elle vérifie un secret privé grâce à `daymark_verify_cron`.
3. Configurer les secrets Edge `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `VAPID_SUBJECT`. La clé publique doit correspondre à celle de `updates.js`. Garder la clé privée dans Supabase uniquement.
4. Exécuter `push-cron.sql`. Le secret du planificateur est généré dans Supabase Vault. Le script programme une vérification chaque minute.

## Réception

Sur iPhone, ajouter Daymark à l’écran d’accueil depuis Safari, ouvrir cette icône et autoriser les notifications. La réception dépend du réseau, du téléphone et de ses réglages.

Un rappel de début est renouvelé après au moins huit minutes sans confirmation, pendant 24 heures au maximum. Une confirmation tardive décale les tâches suivantes non commencées en conservant leur durée et leurs intervalles.

Les sons et vibrations des notifications système suivent les réglages du téléphone. Les tonalités personnalisées de Daymark fonctionnent dans l’application ouverte lorsque le navigateur le permet.
