# AvasPocket — Document de conception

Jeu web de soins d'un oiseau virtuel (projet final, Programmation web 2).
Ce document résume toutes les décisions prises. Les nombres marqués *(à ajuster)* sont des valeurs de départ.

---

## 0. Les exigences du projet, appliquées au jeu

| Exigence | Dans AvasPocket |
|---|---|
| **Mécanique du jeu** | Actions du joueur : nourrir, abreuver, baigner, caresser, faire jouer, soigner (section 5). Temps : les stats baissent avec le temps écoulé, calculé par le serveur, plus lentement la nuit (section 4). Bonus et malus : affection, pièces, nourriture et jouet préférés, maladie, morsure (sections 4 à 7). Terminaison : la graduation à la volière (section 9). |
| **Flux d'une partie** | **En attente** (pas d'oiseau : écran d'adoption) → **en cours** (oiseau actif) → **terminée** (l'oiseau gradue et entre à la volière). Ensuite, le joueur adopte un nouvel oiseau. Il n'y a pas de défaite : un oiseau négligé tombe malade, mais il ne part jamais (choix de conception). |
| **Ressources de l'API (≥ 3, liées)** | Joueurs, session, espèces, oiseaux, soins, inventaire, articles, achats, volière (section 1). Un oiseau appartient à un joueur et est d'une espèce ; un soin vise un oiseau ; un achat vise un article ; la volière appartient au joueur. |
| **Tables (≥ 3, liées)** | 14 tables (section 10). |
| **Écrans (≥ 4)** | Site : connexion, inscription, accueil, mon compte, volière, page introuvable. Jeu : adoption, oiseau, boutique de Milo. |
| **Les quatre opérations (CRUD)** | Le compte joueur : `POST /api/joueurs` (créer), `GET`, `PUT` et `DELETE /api/joueurs/moi` (lire, modifier, supprimer), sur la page **Mon compte**. |
| **Validation côté serveur** | Les règles du jeu : le serveur vérifie chaque soin et chaque achat, et calcule lui-même les stats, les pièces et la graduation. Godot n'envoie que des actions, jamais des valeurs. Les erreurs de formulaire sont renvoyées par champ. |
| **Réponses JSON, format constant** | Succès : `{ "donnees": ... }`. Erreur : `{ "erreur": { "message", "champs" } }`, même pour 404 et 500. |
| **Authentification (401)** | Comptes avec mot de passe haché (bcrypt), session par cookie. Toute route `/api` du joueur refuse une requête non connectée avec un **401**. |
| **Autorisation (403)** | On ne soigne et on ne fait graduer que **son propre** oiseau : un oiseau d'un autre joueur donne un **403** (404 s'il n'existe pas). |
| **Résultat conservé en base** | À la graduation, l'oiseau passe au statut `aviary` avec sa date (`graduated_at`) : c'est l'historique affiché dans **Ma volière**. |
| **Composants réutilisés** | En-tête et pied de page (`includes/`), sur toutes les pages du site. |
| **Module d'appels à l'API** | `public/views/JS/api.js` pour le site, `Api.gd` pour le jeu. |
| **Page introuvable** | `404.html` pour toute adresse inconnue ; une adresse `/api` inconnue renvoie un 404 en JSON. |
| **Secrets hors du code** | `.env` (absent du dépôt), modèle dans `.env.example`. |
| **Données de départ** | `schema.sql` (les tables) puis `donnees.sql` (espèces, jouets, nourriture, médicament). |

### Fonctionnalité distinctive
**L'oiseau a le droit de refuser (le consentement).** Le joueur ne fait pas ce qu'il veut de son oiseau : l'oiseau refuse ce dont il n'a pas besoin, ce qui est mauvais pour lui, ou ce qui le dérange quand il est malade (il mord). Un refus n'est pas une erreur, ne coûte rien et ne rapporte rien. Le joueur doit observer son oiseau et découvrir ses préférences (section 5).

Elle s'appuie sur une deuxième particularité : **le jour et la nuit selon le fuseau horaire du joueur** (section 4).

---

## 1. Architecture

| Partie | Technologie | Rôle |
|---|---|---|
| Site web | HTML, CSS, JavaScript (`public/views/`) | Inscription, connexion, accueil, compte, volière |
| Serveur | Node.js + Express 5 (`server.js`, `API/`) | Comptes, sessions, toutes les règles du jeu |
| Base de données | MySQL / MariaDB (XAMPP), base `avaspocket` | Joueurs, oiseaux, boutique, volière |
| Jeu | Godot 4.7, export Web (`public/game/`) | Affichage de l'oiseau, animations, boutons, boutique |

- Le jeu Godot est servi par Express à `/game/` (même origine que l'API), donc le cookie de session suit automatiquement les requêtes `HTTPRequest`.
- **Le serveur décide de tout.** Godot envoie seulement des *actions* (« nourrir avec une pomme »), jamais des valeurs (« faim = 5 », « pièces = 999 »).
- Dans l'éditeur Godot (F6), on n'est pas connecté : les scènes utilisent de **fausses données** (`ESPECES_TEST`, `OISEAU_TEST`, `INVENTAIRE_TEST`, `CATALOGUE_TEST`), de la même forme que les réponses du serveur. Le vrai test se fait dans le navigateur.

### Organisation du serveur (`API/`)

| Dossier | Contenu |
|---|---|
| `routes/` | Un routeur par ressource : `joueurs`, `session`, `especes`, `oiseaux`, `inventaire`, `articles`, `achats`, `voliere` |
| `modeles/` | L'accès aux données partagé : `oiseau.js` (lire l'oiseau à jour), `pieces.js` (le seul endroit qui change le solde), `catalogue.js` |
| `regles/` | Les règles, sans SQL : `gamerules.js` (temps, soins, graduation, testé avec `npm test`), `validation.js` (les champs) |
| `outils/` | `reponses.js` (format des réponses, `ErreurApi`), `session.js` (`requireLogin`, ouvrir et fermer une session) |
| `Database/` | `db.js` (connexion), `transaction.js`, `schema.sql`, `donnees.sql` |

- Les erreurs sont **lancées** (`throw new ErreurApi(409, "...")`) ; Express 5 les envoie au gestionnaire d'erreurs à la fin de `server.js`, qui répond en JSON. Une erreur imprévue donne un 500 sans détails (le détail reste dans la console du serveur).
- Les actions qui touchent plusieurs tables (adopter, soigner, acheter, graduer) se font dans une **transaction** qui verrouille d'abord le joueur (`SELECT … FOR UPDATE`) : un double clic est traité une requête après l'autre.

### Les routes de l'API

| Méthode | Adresse | Rôle |
|---|---|---|
| POST | `/api/joueurs` | S'inscrire (201) |
| GET | `/api/joueurs/moi` | Lire son profil et ses pièces |
| PUT | `/api/joueurs/moi` | Modifier son courriel, son fuseau horaire ou son mot de passe |
| DELETE | `/api/joueurs/moi` | Supprimer son compte (mot de passe demandé ; tout ce qui lui appartient est supprimé) |
| GET | `/api/joueurs/moi/inventaire` | Nourriture, jouets et médicaments possédés |
| GET | `/api/joueurs/moi/voliere` | Les oiseaux gradués (l'historique) |
| POST | `/api/joueurs/moi/voliere` | Envoyer son oiseau à la volière (graduation) |
| POST | `/api/session` | Se connecter (201) |
| DELETE | `/api/session` | Se déconnecter |
| GET | `/api/especes` | Les espèces et variations que ce joueur peut adopter |
| GET | `/api/oiseaux/actif` | Son oiseau actif, mis à jour (`null` s'il n'en a pas) |
| POST | `/api/oiseaux` | Adopter (201) |
| POST | `/api/oiseaux/:id/soins` | Donner un soin : boire, bain, caresser, manger, jouer, soigner (201) |
| GET | `/api/articles` | Le catalogue de la boutique |
| POST | `/api/achats` | Acheter une nourriture, un jouet ou un médicament (201) |

| Code | Quand |
|---|---|
| 400 | Un champ n'est pas valide (détails dans `champs`), ou pas assez de pièces |
| 401 | Pas connecté, ou mauvais identifiants |
| 403 | L'oiseau existe, mais il appartient à un autre joueur |
| 404 | La chose n'existe pas |
| 409 | Conflit : nom déjà pris, déjà un oiseau, jouet déjà acheté, oiseau déjà à la volière, pas encore prêt à graduer |
| 500 | Erreur du serveur (sans détails) |

### Export Godot (Web)
- Moteur de rendu : **Compatibility** (le seul qui fonctionne sur le web).
- Langage : **GDScript** (C# ne s'exporte pas sur le web).
- Préréglage Web : **Thread Support désactivé**, **Progressive Web App désactivé** (son service worker garde de vieilles versions en cache).
- Exporter vers `public/game/index.html`. Le projet source Godot reste à part (son dossier `.godot/` ne va pas dans Git). **L'export doit être commité** : c'est la seule version du jeu que le correcteur peut lancer.
- **Noms de fichiers en minuscules, sans accents** : l'export web respecte les majuscules (ex. `Api.gd` ≠ `api.gd`).

---

## 2. Comptes joueurs ✅

- Inscription : nom d'utilisateur (3–20 caractères, lettres/chiffres/_), courriel, mot de passe (8–72 caractères) haché avec **bcrypt**. Toutes les erreurs sont renvoyées d'un coup, une sous chaque champ.
- Le fuseau horaire du navigateur est enregistré à l'inscription (pour le jour/la nuit).
- Connexion avec session (cookie `avaspocket.sid`), « Se souvenir de moi » = 30 jours.
- **Mon compte** : modifier son courriel, son fuseau horaire ou son mot de passe (le mot de passe actuel est demandé pour le courriel et le mot de passe) ; supprimer son compte.
- Pages protégées : `/`, `/index.html`, `/compte.html`, `/voliere.html`, `/game/`. Un joueur déjà connecté qui ouvre la connexion ou l'inscription est renvoyé à l'accueil.
- Chaque joueur commence avec **50 pièces**.

---

## 3. L'oiseau ✅

- Appartient à un joueur. **Un seul oiseau actif à la fois** (vérifié par le serveur, avec une transaction).
- Attributs : nom (2–20 caractères), genre, espèce, variation.
- Espèces de départ : **Inséparable** (Lovebird) et **Calopsitte** (Cockatiel). La **Perruche** (Budgie) se débloque avec la première graduation (section 9).
- **Le genre commence toujours « inconnu »** (le test d'ADN est une idée pour plus tard, section 8).

### Adoption (écran Godot)
1. Cartes d'espèces avec chevrons (image, nom, description) → « Choisir ».
2. La variation de départ est prise automatiquement.
3. Page du nom → « Adopter ». L'oiseau est enregistré **seulement à ce moment** (pas de moitié d'oiseau sauvegardé).
4. Le jeu commence. Un joueur qui a déjà un oiseau va directement à l'écran du jeu.

### Trousse de départ (à l'adoption, dans la même transaction)
- **1 Balançoire** (le seul jouet présent dans les listes des trois espèces), gardée pour toujours.
- **3 Mélanges de graines**.

### Statistiques (0 à 5, où 5 = le mieux)
Les stats sont des **nombres à virgule** (`DECIMAL(4,2)`) : elles baissent un peu à chaque minute.

| Stat | 5 veut dire | Monte avec |
|---|---|---|
| Faim (`hunger`) | rassasié | Manger |
| Soif (`thirst`) | pas soif | Boire |
| Bonheur (`happiness`) | très heureux | Jouer, Caresser, nourriture préférée |
| Propreté (`tidiness`) | propre | Bain |
| Affection (`affection`) | très attaché | **Jamais directement** (voir section 4) |

### Humeur et état affiché
- Humeur selon la stat la plus basse : **content** (≥ 2,5), **neutre** (≥ 1), **triste** (< 1).
- Ordre de priorité pour l'affichage : **malade**, puis **endormi**, puis l'humeur.

### Besoins par espèce et variation
- Chaque espèce et chaque variation a un multiplicateur par stat (`hunger_need`, `thirst_need`, ...). 1.00 = normal, plus haut = la stat baisse plus vite.
- **Besoin final = besoin de l'espèce × besoin de la variation** (calculé dans la requête SQL).
- Pour l'affection, plus bas = l'oiseau s'attache plus facilement.
- Exemples : Calopsitte mange plus (plus grosse) ; Inséparable a besoin de beaucoup d'attention ; **Perruche anglaise** = faim 1.25 (plus grosse) mais affection 0.75 (plus calme).

---

## 4. Le temps ✅

### Principe : « rattraper le temps quand on regarde »
Aucun minuteur ne tourne sur le serveur. Chaque fois qu'on demande l'oiseau (`lireOiseauActif`), le serveur **rejoue le temps écoulé** depuis `stats_updated_at`, par tranches de 15 minutes de jeu, puis enregistre le nouvel état. Les règles sont dans `API/regles/gamerules.js` (sans SQL, testées avec `npm test`).

### Réglages *(à ajuster)*
| Réglage | Valeur |
|---|---|
| Baisse d'une stat | 1 point toutes les 1 point toutes les 2 h 24 de jeu (de plein à 0 en 12 h)
| Nuit | **21 h à 7 h**, heure du joueur : stats **deux fois moins vite**, l'oiseau dort |
| Affection | **+1 par jour de jeu** si toutes les autres stats ≥ 3 ; **−1 par 12 h** si une stat ≤ 1 |
| Maladie | une stat vitale (faim, soif, bonheur) à 0 pendant **12 h de jeu** |
| Âge maximum | **30 jours de jeu** |
| Étapes de vie | 0–2 j oisillon, 3–9 bébé, 10–19 juvénile, 20–30 adulte |

### Réglages du `.env` (tests et démo)
- `VITESSE_TEMPS=60` : 1 minute réelle = 1 heure de jeu (1 = temps réel).
- `VITESSE_TEMPS=1` : temps réel.
- `NUIT=off` : jamais de nuit (pour tester le soir). **À enlever pour le vrai jeu et la démo.**
- Changer le `.env` demande de **redémarrer le serveur** à la main.

### Jour et nuit
- La nuit : **aucune action** sur l'oiseau, sauf lui donner son médicament ; fond de nuit, dessin « dort ».
- La **boutique** reste ouverte la nuit. Le médicament continue d'agir pendant le sommeil.
s
### Affection
- Commence à **0** (un nouvel oiseau est timide). Le joueur ne la monte jamais directement : elle reflète la qualité des soins dans le temps.

---

## 5. Activités ✅

Route : `POST /api/oiseaux/:id/soins` (`{ type, food_id?, toy_id?, medicine_id? }`). Les gains sont dans `regles/gamerules.js`.

| Activité | Effet | Utilise |
|---|---|---|
| Boire | soif **+2** | Rien (l'eau est gratuite) |
| Bain | propreté **+2** | Rien |
| Caresser | bonheur **+1** | Rien |
| Manger | faim + valeur de la nourriture | Une nourriture de l'inventaire (−1) |
| Jouer | bonheur **+1**, ou **+2** avec le jouet préféré | Un jouet possédé, de la liste de l'espèce |
| Soigner | l'oiseau malade passe **en convalescence** (section 7) | Un médicament de l'inventaire (−1) |

Chaque soin **accepté** rapporte **+2 pièces**. Un refus ne rapporte rien.

### L'oiseau a le droit de refuser (consentement)
L'oiseau peut dire non au joueur. Un refus n'est pas une erreur : rien ne change, et **ce qui est refusé n'est pas utilisé** (nourriture, médicament).
- La nuit : il dort.
- Une stat déjà presque pleine (**4,5 ou plus**) : il n'en a pas besoin (ex. « Confetti n'a plus faim. »). Le seuil de 4,5 empêche de gagner des pièces en cliquant sans arrêt.
- Une **mauvaise nourriture** : refusée, pas mangée du tout.
- Un jouet hors de la liste de son espèce : « ne s'intéresse pas à ce jouet ».
- Malade ou en convalescence : pas de jeu, et le caresser provoque une **morsure** (l'oiseau se secoue à l'écran).
- Un médicament quand il n'est pas malade, ou qu'il en a déjà pris un : refusé et gardé.

### Jouets
- Achetés **une fois**, gardés **pour toujours**, appartiennent au **joueur** (le prochain oiseau peut s'en servir).
- Chaque espèce a sa liste de jouets et **un favori** :
  - Inséparable : Jouet à déchiqueter ★, Balançoire, Échelle, Balle de fouille
  - Perruche : Clochette ★, Perles de bois, Échelle, Balançoire
  - Calopsitte : Boîte à musique ★, Clochette, Balançoire, Balle de fouille
- **Pas de miroirs** : dans la réalité, ils peuvent causer des comportements hormonaux chez les oiseaux.

### Nourriture
- Achetée et **consommée** (inventaire avec quantité).
- **La nourriture nourrit, c'est tout.** Seule une nourriture **préférée** donne aussi **+1 bonheur**.
- Préférées :
  - Perruche : **grappe de millet**
  - Inséparable : **laitue** et **pomme**
  - Calopsitte : **grappe de millet** et **brocoli**
- **Mauvaise** pour les trois espèces : gros granulés (trop gros, prévus pour un futur ara) → refusés.
- L'inventaire ne dit **pas** quelles nourritures ou quels jouets sont les préférés : le joueur les découvre en essayant (« Confetti adore ça ! »).

---

## 6. Économie (pièces) ✅

- Départ : **50 pièces**. Les pièces appartiennent au **compte**, pas à l'oiseau.
- Gains : **+2** par soin accepté ; **+100** quand un oiseau gradue.
- Dépenses : la **boutique de Milo**, avec trois onglets : Nourriture, Jouets, Soins.
- Achats **atomiques** : les pièces sont retirées seulement si le solde suffit, en une seule requête SQL (pas de solde négatif avec un double clic). Les prix viennent toujours de la base, jamais du jeu.
- Un jouet déjà possédé ne peut pas être racheté (409).

---

## 7. Maladie et médicaments ✅

- Si la faim, la soif ou le bonheur reste à 0 pendant **12 h de jeu** → l'oiseau devient **malade**.
- Malade : pas de jeu, morsure si on le caresse, mais manger, boire et le bain fonctionnent encore. Ne peut pas aller à la volière.
- Le bouton **Soigner** apparaît seulement quand l'oiseau est malade. Il utilise un **médicament pour oiseau** (30 pièces dans l'onglet Soins de la boutique).
- Le médicament fonctionne **même la nuit**. L'oiseau passe **en convalescence** pendant **3 heures de jeu** : mêmes règles que malade (pas de jeu, morsure).
- Guéri : chaque stat sous 2 remonte à 2 (état neutre).

---

## 8. Idées pour plus tard ⬜

Ces idées ont été mises de côté pour garder le projet réalisable :
- **Vétérinaire** : une visite gratuite tous les 7 jours (`last_free_vet` existe déjà dans `users`). Le médicament, lui, se vend dans la boutique.
- **Test d'ADN** (découvrir le genre) : 20 pièces, à partir de l'étape juvénile avec au moins 2/5 d'affection, une seule fois par oiseau, mâle ou femelle au hasard (50/50). La colonne `gender` accepte déjà `male`, `female` et `unknown`.
- **Récompense de connexion quotidienne** (+10, `last_daily_reward`) et **filet de sécurité** (un mélange de graines gratuit pour un joueur sans nourriture ni pièces).
- Un état « En convalescence » affiché, avec son propre dessin.

---

## 9. Volière ✅

- L'oiseau **gradue** quand il est **adulte** (20 jours de jeu), que son **affection est à 5** et qu'il est **en santé**. Le serveur vérifie les trois conditions (`conditionsGraduation`) et nomme celles qui manquent.
- Le bouton **Volière** apparaît dans le jeu seulement quand la graduation est possible.
- À la graduation : statut `aviary`, stats figées, date enregistrée (`graduated_at`), **+100 pièces**.
- **Déblocage** : la première graduation débloque la **Perruche** (variation verte) pour ce joueur. Les graduations suivantes ne débloquent rien de plus (on garde trois espèces).
- Le joueur revient ensuite à l'écran d'adoption.
- La page **Ma volière** (`voliere.html`) montre tous les oiseaux gradués : icône, nom, espèce, variation, genre, date d'adoption et date de graduation.

---

## 10. Base de données

- Installation neuve, dans l'ordre : **`schema.sql`** (crée la base et les tables), puis **`donnees.sql`** (les données de départ). **Attention : `schema.sql` efface et recrée la base.**
- `db.js` utilise `decimalNumbers: true` (les DECIMAL arrivent comme des nombres, pas du texte).
- Supprimer un joueur supprime tout ce qui lui appartient (`ON DELETE CASCADE`).

| Table | Contenu |
|---|---|
| `users` | Comptes, pièces, fuseau horaire, dernière récompense quotidienne, dernier véto gratuit |
| `species` | Espèces et leurs besoins |
| `species_variations` | Variations, besoins, variation de départ ou non |
| `birds` | Oiseaux, stats, santé, statut actif/volière, date de graduation |
| `user_unlocks` | Variations débloquées par joueur |
| `activities` | Manger, Boire, Bain, Jouer, Caresser |
| `toys`, `species_toys`, `user_toys` | Jouets, listes par espèce (favori), jouets possédés |
| `foods`, `species_foods`, `user_food_inventory` | Nourritures, favorite/bonne/mauvaise par espèce, inventaire |
| `medicines`, `user_medicine_inventory` | Médicaments, médicaments possédés |

**Ajouter du contenu plus tard** (ex. un ara, un conure) : seulement des `INSERT` dans `donnees.sql`.

---

## 11. Dessins

- Oiseaux du jeu : PNG transparent, même cadrage pour tous, dans `res://oiseaux/`. Les états de chaque espèce sont dans `res://oiseaux/{espece}_sprites/` (ex. `lovebird_hungry.png`, `lovebird_sick.png`) ; si un dessin manque, le jeu prend celui à la racine.
- Milo, le caissier de la boutique : `res://oiseaux/milo.png`.
- Objets de la boutique : `res://images/items/{nom}_item.png` (ex. `swing_item.png`, `bird_medicine_item.png`).
- Fonds : `res://images/fonds/`.
- Site web : icônes des oiseaux de la volière dans `public/views/images/oiseaux/` (`lovebird.png`, `budgie.png`, `cockatiel.png`).

---

## 12. Ordre de construction

1. ✅ Base de données
2. ✅ Inscription, connexion, déconnexion
3. ✅ Création de l'oiseau (cartes, nom, trousse de départ)
4. ✅ Règles du temps (stats, nuit, affection, maladie, âge) + tests
5. ✅ Actions (boire, bain, caresser, manger, jouer) et refus de l'oiseau
6. ✅ Écran du jeu dans Godot (barres, état, boutons, menus d'objets)
7. ✅ Boutique et pièces
8. ✅ API REST (un routeur par ressource, format constant, erreurs par champ, CRUD du compte, 403)
9. ✅ Médicaments (onglet Soins, soigner un oiseau malade)
10. ✅ Volière, graduation et déblocage de la perruche
11. ✅ Pages Mon compte, Ma volière, page introuvable
12. ⬜ Finitions, démo

## Questions encore ouvertes
- Hébergement en ligne : il doit supporter **Node + MySQL**.