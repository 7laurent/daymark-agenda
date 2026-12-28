# Daymark — configuration Supabase

## Authentification

- Provider e-mail : activé.
- Inscription : adresse e-mail et mot de passe via `auth.signUp()`.
- Confirmation de l’adresse e-mail : désactivée dans le tableau de bord Supabase afin que l’inscription ouvre une session directement.
- Connexion : `auth.signInWithPassword()`.
- Aucun code OTP n’est demandé par l’application.
- À l’inscription, prénom, nom et date de naissance sont enregistrés dans les métadonnées du compte Auth (`first_name`, `last_name`, `birth_date`).
- Le prénom sert à personnaliser le message d’accueil ; le nom complet apparaît dans l’en-tête de l’application.
- Les paramètres enregistrent également la langue choisie (`language`) et le chemin de la photo (`avatar_path`) dans les métadonnées Auth.
- Les mots de passe ne sont jamais lisibles par l’application. Le réglage permet d’en choisir un nouveau, et de l’afficher ou le masquer pendant la saisie.

## Photos de profil

[`profile-storage.sql`](./profile-storage.sql) prépare un bucket privé `avatars` et des règles RLS qui limitent chaque utilisateur à son propre dossier. Cette configuration doit être appliquée dans le SQL Editor Supabase avant que l’envoi des photos fonctionne.

Le réglage « Confirm email » est une option Auth du tableau de bord, pas une modification SQL. Il a été enregistré dans **Authentication → Sign In / Providers** du projet `daymark_agenda`.

## Base de données

[`schema.sql`](./schema.sql) décrit le schéma courant de `public.tasks`, les colonnes de planification, de rappels et de validation, l’index utilisateur, les règles RLS et la publication Realtime. Le fichier est idempotent pour pouvoir être rejoué sans recréer les objets existants.

Quand le schéma change dans Supabase, mettre à jour ce fichier pour garder une copie locale cohérente.

## Installation de Daymark comme application (PWA)

Les fichiers `manifest.webmanifest`, `sw.js` et `assets/icons/daymark-192.png` / `daymark-512.png` rendent Daymark installable et mettent l’interface en cache pour un démarrage hors ligne. Le bouton d’installation apparaît dans l’en-tête quand le navigateur le propose.

Une PWA doit être ouverte depuis une adresse HTTPS (ou `localhost` pour le développement). Le double-clic sur `index.html` depuis un chemin `file:///` ne permet ni d’activer le service worker ni d’installer l’application. Publie le dossier `daymark-agenda` sur un hébergement HTTPS (par exemple GitHub Pages, Netlify ou Vercel), puis ouvre son adresse dans le navigateur.

- Chrome ou Edge sur ordinateur/Android : ouvre le site HTTPS et choisis **Installer Daymark** (le bouton de téléchargement dans l’en-tête peut aussi apparaître).
- iPhone/iPad : ouvre l’adresse dans Safari, touche **Partager**, puis **Sur l’écran d’accueil**.

Le cache permet de rouvrir l’interface sans réseau. La connexion et la synchronisation Supabase ont toujours besoin d’Internet. Les rappels programmés dans la page ne s’exécutent pas en arrière-plan après fermeture du navigateur ; il faudra un service de notifications push côté serveur pour ce comportement.
