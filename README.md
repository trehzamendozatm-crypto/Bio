# Biozone

Site public + API + bot Telegram dans un seul serveur Node.js (18+), **sans aucune dépendance à installer**.

## 1. Déployer sur Render
1. **Décompressez le zip** et envoyez son *contenu* sur GitHub, à la racine du dépôt : `server.js`, `index.html`, `logo.jpg`, `package.json` (côte à côte, sans dossier).
2. Render > New > Web Service > votre dépôt. Runtime **Node** · Build `echo ok` · Start `node server.js` · Health Check `/healthz`.
3. Variables d'environnement :
   - `BOT_TOKEN` : token de @BotFather
   - `ADMIN_IDS` : vos identifiants Telegram (obtenez le vôtre avec @userinfobot), séparés par des virgules
   - `STORAGE_CHAT_ID` : voir l'étape 2 (indispensable pour ne rien perdre)
4. @BotFather : `/newapp` > votre bot > « Biozone » > URL `https://votre-service.onrender.com/?app=1`.

## 2. Ne plus perdre les comptes (STORAGE_CHAT_ID)
Render gratuit efface le disque à chaque redémarrage. Biozone se sauvegarde donc tout seul dans Telegram :
1. Créez un **canal privé** « Biozone Stockage ».
2. Ajoutez votre bot comme **administrateur** du canal (c'est obligatoire : un bot ne reçoit rien d'un canal tant qu'il n'est pas administrateur). Activez ces droits : **Publier des messages**, **Modifier les messages des autres** (nécessaire pour épingler), **Supprimer les messages des autres**.
3. Dès que le bot devient administrateur, il vous envoie en privé l'identifiant du canal (du type `-1001234567890`). Vous pouvez aussi écrire `/id` dans le canal. Envoyez `/diagnostic` au bot pour vérifier les droits à tout moment.
4. Mettez cet identifiant dans la variable `STORAGE_CHAT_ID` sur Render.
Au démarrage, la base est restaurée depuis le message épinglé du canal ; après chaque changement elle est sauvegardée (et à l'arrêt du service). Ce canal sert aussi à stocker les photos, vidéos et musiques envoyées depuis le site. Ne le supprimez pas.
Alternative payante : un disque Render monté sur `/var/data` avec `DATA_DIR=/var/data`.

## 3. Canaux obligatoires (jusqu'à 5)
Au premier lancement : canal `@biozonetm` et groupe `https://t.me/+ycQ7yE40s90xMzhk`. Pour que l'adhésion soit **vérifiée**, le bot doit être administrateur de chaque canal/groupe, et Biozone doit connaître son identifiant :
- Canal public : `@biozonetm` fonctionne tel quel.
- Groupe privé : ajoutez le bot comme administrateur, envoyez `/id` dans le groupe, puis dans le bot (admin) : `/canal_id 2 -100XXXXXXXXXX`.
- Gestion : `/canaux`, `/canal_ajouter ID LIEN Nom`, `/canal_supprimer N`.

## 4. Comptes web (sans Telegram)
Création de compte avec e-mail + mot de passe + vérification anti-robot. Pour envoyer un code de vérification par e-mail, créez un compte sur resend.com et ajoutez `RESEND_API_KEY` (et `MAIL_FROM`). Sans cette clé, le compte est créé directement après la vérification anti-robot.
Les comptes web peuvent publier, personnaliser et utiliser des pièces (parrainage, bons). La recharge par étoiles exige Telegram.

## Fonctions : 5 gratuites + 20 premium
Gratuites : publications, stories, réseaux sociaux (4 à 5), fonds de base, profil de base.
Premium (déblocage unique en pièces, prix et état modifiables par l'admin) : motif animé, icônes autour de la photo, certification, styles de badge, image en badge, FAQ, musique, fond perso, fonds animés, fonds vidéo, styles de cadre, cadrage de la photo, polices du nom, couleur du profil, portfolio, vente (bouton Acheter), live, publicités, liens des modèles, statistiques.
Les admins (`ADMIN_IDS`) ont tout. Admin : `/fonctions` (activer/désactiver), `/fonction ID on|off|prix`, `/donner ID fonction`, `/retirer ID fonction`.

## Modèles d'écran (inspirés de vos deux images)
10 modèles à deux parties : panneau flou (date, heure, liens avec icônes) + votre image (à droite) : 6 « Split » avec alphabet et 4 « Good Morning » avec liste de liens. Prix : 200 pièces = 20 ⭐ par modèle (`MODEL_PRIX`). L'utilisateur change l'image (menu Apparence), ajoute ses vrais liens (https, tel:, mailto:) et sa ligne personnalisée. Admin : `/modeles` (activer ou désactiver chaque modèle), `/modele_prix N prix`.

## Publicités
L'admin publie une publicité en envoyant une photo/vidéo au bot puis « 📢 Publicité » (`Titre | lien`). Un utilisateur disposant de la fonction « Publicités » fait de même : ${AD_PRIX} pièces pour ${AD_JOURS} jours (`AD_PRIX`, `AD_JOURS`), validation par l'admin (remboursement si refus). Elles s'affichent en carte « Sponsorisé » dans les pages ; impressions et clics comptés. Admin : `/pubs`. Utilisateur : `/mes_pubs`.

## Économie (variables modifiables)
- Inscription : 10 pièces (`COINS_BONUS`). Parrainage : +5 au parrain (`REF_BONUS`), +2 au filleul. 1 étoile = 10 pièces (`PIECES_PAR_ETOILE`).
- À l'usage : musique 5 (`MUSIC_PRIX`), fond photo 3 (`FOND_IMG_PRIX`), fond vidéo 5 (`FOND_VID_PRIX`).
- Prix par défaut de la certification et des animations : `CERT_PRIX` (200), `FX_PRIX` (5). Les autres fonctions : 5 à 20 pièces, réglables avec `/fonction`.
- Réseaux à choisir à l'inscription : 4 à 5 (`RESEAUX_MIN`).

## Commandes
Publiques : /start /aide /voir /prix /id
Privées : /monprofil /app /publier /mes_posts /modeles /fonctions /portfolio /photo /musique /fond /solde /recharger /inviter /bon /mes_pubs /badge /faq
Admin : /admin /diagnostic /stats /utilisateurs /modeles /modele_prix /fonctions /fonction /pubs /canaux /canal_ajouter /canal_id /canal_supprimer /fonds /fond_prix /donner /retirer /pieces /creer_bon /bannir /debannir /diffuser

Boutons : les boutons du bot ont les couleurs officielles de Telegram (bleu, vert, rouge). Telegram ne permet pas d'animer un bouton : les retours sont instantanés (notifications, messages qui se transforment, effets de fête). Sur le site, les boutons sont animés (vague au toucher, rebond, pulsation).

## En cas d'erreur
- *package.json introuvable* : les fichiers ne sont pas à la racine du dépôt.
- *Page « index.html introuvable »* : envoyez `index.html` et `logo.jpg` à côté de `server.js` ; les logs listent les fichiers présents.
- *« BOT_TOKEN invalide »* : recopiez le token complet.
- *Le bot ne répond pas dans un canal* : il doit être administrateur du canal avec « Publier des messages ». Retirez-le puis ajoutez-le de nouveau : il vous écrit alors en privé l'identifiant et les droits qui manquent. `/diagnostic` donne l'état complet.
- *Le bot ne répond pas* : une seule instance peut lire un bot. Arrêtez tout autre service qui utilise le même token.
- *« Sauvegarde Telegram impossible »* : le bot n'est pas administrateur du canal de stockage, ou l'identifiant est faux.
- *Adhésion non vérifiée* : le bot n'est pas administrateur du canal ou le groupe n'a pas d'identifiant (étape 3).
