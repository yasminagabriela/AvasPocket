# AvasPocket — Document de conception

Jeu web de soins d'un oiseau virtuel (projet final, Programmation web 2).
Ce document résume toutes les décisions prises. Les nombres marqués *(à ajuster)* sont des valeurs de départ.

---

## 1. Architecture

| Partie | Technologie | Rôle |
|---|---|---|
| Site web | HTML, CSS, JavaScript (`public/views/`) | Inscription, connexion, pages du joueur |
| Serveur | Node.js + Express (`server.js`, `API/`) | Comptes, sessions, toutes les règles du jeu |
| Base de données | MySQL / MariaDB (XAMPP), base `avaspocket` | Joueurs, oiseaux, boutique, volière |
| Jeu | Godot 4.7, export Web (`public/game/`) | Affichage de l'oiseau, animations, boutons |

- Le jeu Godot est servi par Express à `/game/` (même origine que l'API), donc le cookie de session suit automatiquement les requêtes `HTTPRequest`.
- **Le serveur décide de tout.** Godot envoie seulement des *actions* (« nourrir avec une pomme »), jamais des valeurs (« faim = 5 », « pièces = 999 »).
- Dans l'éditeur Godot (F6), on n'est pas connecté : les scènes utilisent de **fausses données** (`ESPECES_TEST`, `OISEAU_TEST`, `INVENTAIRE_TEST`). Le vrai test se fait dans le navigateur.

### Export Godot (Web)
- Moteur de rendu : **Compatibility** (le seul qui fonctionne sur le web).
- Langage : **GDScript** (C# ne s'exporte pas sur le web).
- Préréglage Web : **Thread Support désactivé**, **Progressive Web App désactivé** (son service worker garde de vieilles versions en cache).
- Exporter vers `public/game/index.html`. Le projet source Godot reste à part (son dossier `.godot/` ne va pas dans Git).
- **Noms de fichiers en minuscules, sans accents** : l'export web respecte les majuscules (ex. `Api.gd` ≠ `api.gd`).

---

## 2. Comptes joueurs ✅

- Inscription : nom d'utilisateur (3–20 caractères, lettres/chiffres/_), courriel, mot de passe (8–72 caractères) haché avec **bcrypt**.
- Le fuseau horaire du navigateur est enregistré à l'inscription (pour le jour/la nuit).
- Connexion avec session (cookie `avaspocket.sid`), « Se souvenir de moi » = 30 jours.
- Pages protégées : `/`, `/index.html`, `/game/`.
- Chaque joueur commence avec **50 pièces**.

---

## 3. L'oiseau ✅

- Appartient à un joueur. **Un seul oiseau actif à la fois** (vérifié par le serveur, avec une transaction).
- Attributs : nom (2–20 caractères), genre, espèce, variation.
- Espèces de départ : **Inséparable** (Lovebird), **Perruche** (Budgie), **Calopsitte** (Cockatiel).
- Chaque espèce a une variation de départ ; les autres se débloquent (voir Volière).
- **Le genre commence toujours « inconnu »** : on le découvre avec un **test d'ADN chez le vétérinaire** (voir section 8).

### Adoption (écran Godot)
1. Cartes d'espèces avec chevrons (image, nom, description) → « Choisir ».
2. La variation de départ est prise automatiquement (une seule pour l'instant).
3. Page du nom → « Adopter ». L'oiseau est enregistré **seulement à ce moment** (pas de moitié d'oiseau sauvegardé).
4. Le jeu commence. Un joueur qui a déjà un oiseau va directement à l'écran du jeu.

### Trousse de départ (à l'adoption, dans la même transaction)
- **1 Balançoire** (le seul jouet présent dans les listes des trois espèces), gardée pour toujours.
- **3 Mélanges de graines**.

### Statistiques (0 à 5, où 5 = le mieux)
Les stats sont des **nombres à virgule** (`DECIMAL(4,2)`, migration 002) : elles baissent un peu à chaque minute.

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
Aucun minuteur ne tourne sur le serveur. Chaque fois qu'on demande l'oiseau (`lireOiseauActif`), le serveur **rejoue le temps écoulé** depuis `stats_updated_at`, par tranches de 15 minutes de jeu, puis enregistre le nouvel état. Les règles sont dans `API/gamerules.js` (sans SQL, testées avec `npm test`).

### Réglages *(à ajuster)*
| Réglage | Valeur |
|---|---|
| Baisse d'une stat | 1 point toutes les **4 h de jeu** × besoin final (≈ 20 h de plein à 0) |
| Nuit | **21 h à 7 h**, heure du joueur : stats **deux fois moins vite**, l'oiseau dort |
| Affection | **+1 par jour de jeu** si toutes les autres stats ≥ 4 ; **−1 par 12 h** si une stat ≤ 1 |
| Maladie | une stat vitale (faim, soif, bonheur) à 0 pendant **12 h de jeu** |
| Âge maximum | **30 jours de jeu** |
| Étapes de vie | 0–2 j oisillon, 3–9 bébé, 10–19 juvénile, 20–30 adulte |

### Réglages du `.env` (tests et démo)
- `VITESSE_TEMPS=60` : 1 minute réelle = 1 heure de jeu (1 = temps réel).
- `NUIT=off` : jamais de nuit (pour tester le soir). **À enlever pour le vrai jeu et la démo.**
- Changer le `.env` demande de **redémarrer le serveur** à la main.

### Jour et nuit
- La nuit : **aucune action** sur l'oiseau, fond de nuit, dessin « dort ».
- La **boutique** et le **vétérinaire** restent ouverts la nuit. Le médicament continue d'agir pendant le sommeil.

### Affection
- Commence à **0** (un nouvel oiseau est timide). Le joueur ne la monte jamais directement : elle reflète la qualité des soins dans le temps.

---

## 5. Activités ✅

Route : `POST /api/oiseau/action` (`{ action, food_id?, toy_id? }`). Les gains sont dans `gamerules.js`.

| Activité | Effet | Utilise |
|---|---|---|
| Boire | soif **+2** | Rien (l'eau est gratuite) |
| Bain | propreté **+2** | Rien |
| Caresser | bonheur **+1** | Rien |
| Manger | faim + valeur de la nourriture | Une nourriture de l'inventaire (−1) |
| Jouer | bonheur **+1**, ou **+2** avec le jouet préféré | Un jouet possédé, de la liste de l'espèce |

### L'oiseau a le droit de refuser (consentement)
L'oiseau peut dire non au joueur. Un refus n'est pas une erreur : rien ne change, et **la nourriture refusée n'est pas utilisée**.
- La nuit : il dort.
- Une stat déjà à 5 : il n'en a pas besoin (ex. « Confetti n'a plus faim. »).
- Une **mauvaise nourriture** : refusée, pas mangée du tout.
- Un jouet hors de la liste de son espèce : « ne s'intéresse pas à ce jouet ».
- Malade : pas de jeu, et le caresser provoque une **morsure** (l'oiseau se secoue à l'écran).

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
- Préférées (migration 003) :
  - Perruche : **grappe de millet**
  - Inséparable : **laitue** et **pomme**
  - Calopsitte : **grappe de millet** et **brocoli**
- **Mauvaise** pour les trois espèces : gros granulés (trop gros, prévus pour un futur ara) → refusés.
- L'inventaire ne dit **pas** quelles nourritures ou quels jouets sont les préférés : le joueur les découvre en essayant (« Confetti adore ça ! »).

---

## 6. Économie (pièces) ⬜

*Les pièces arrivent avec la boutique.*

Gains *(à ajuster)* :
- Connexion quotidienne : +10 (`last_daily_reward`)
- Bonne nourriture donnée quand l'oiseau a faim : +2
- Jeu avec le jouet favori : +3
- Oiseau envoyé à la volière : +100

Règles :
- **Récompenser seulement les actions utiles** (nourrir un oiseau déjà rassasié ne donne rien), pour éviter le spam.
- **Filet de sécurité** : un joueur sans nourriture et sans assez de pièces reçoit un mélange de graines gratuit.
- Achats **atomiques** : retirer les pièces seulement si le solde suffit, en une seule requête SQL (pas de solde négatif avec un double clic).

---

## 7. Maladie

- Si la faim, la soif ou le bonheur reste à 0 pendant **12 h de jeu** → l'oiseau devient **malade** (statut léthargique). ✅
- Malade : pas de jeu, morsure si on le caresse, mais manger, boire et le bain fonctionnent encore. Ne peut pas aller à la volière. ✅
- Guéri : chaque stat sous 2 remonte à 2 (état neutre). ✅
- Les soins se donnent chez le **vétérinaire** (section 8). ⬜

---

## 8. Vétérinaire ⬜

Ouvert **jour et nuit**. Deux services :

### Soigner
- **Médicament** : **30 pièces**, statut « en convalescence », guéri après **3 heures**.
- **Visite gratuite** une fois tous les **7 jours** (`last_free_vet`) : le joueur doit l'utiliser avec sagesse.

### Test d'ADN (découvrir le genre)
- Prix : **20 pièces**.
- Disponible seulement à partir de l'étape **juvénile** et avec au moins **2/5 d'affection** (l'oiseau doit avoir assez confiance pour se laisser examiner).
- **Une seule fois par oiseau** : le serveur refuse un deuxième test.
- Le serveur choisit **mâle ou femelle** (50/50) et l'enregistre dans `gender` ; le jeu l'annonce (« Confetti est une femelle ! »).
- Aucun changement de la base : `gender` accepte déjà `male`, `female` et `unknown`.

---

## 9. Volière ⬜

- L'oiseau « gradue » quand il a l'**âge maximum**, l'**affection à 5** et qu'il est **en santé**.
- S'il atteint 30 jours sans affection maximale, il reste adulte jusqu'à ce qu'il l'obtienne.
- À la graduation : statut `aviary`, stats figées, date enregistrée, une nouvelle variation débloquée, +100 pièces.
- La vue volière montre tous les oiseaux gradués : nom, espèce, variation, date, et ce qu'ils ont débloqué.
- Le joueur choisit ensuite un nouvel oiseau parmi les variations de départ et débloquées.

---

## 10. Base de données

- `API/Database/db.sql` : la base de départ (13 tables). **Attention : l'importer efface et recrée la base.**
- **Migrations** (à exécuter une fois, dans l'ordre, dans phpMyAdmin) :
  - `002_stats_decimales.sql` : stats en nombres à virgule.
  - `003_favoris_nourriture.sql` : valeur `favorite`, la laitue, les nourritures préférées.
- `db.js` utilise `decimalNumbers: true` (les DECIMAL arrivent comme des nombres, pas du texte).

| Table | Contenu |
|---|---|
| `users` | Comptes, pièces, fuseau horaire, dernière récompense quotidienne, dernier véto gratuit |
| `species` | Espèces et leurs besoins |
| `species_variations` | Variations, besoins, variation de départ ou non |
| `birds` | Oiseaux, stats, santé, statut actif/volière |
| `user_unlocks` | Variations débloquées par joueur |
| `activities` | Manger, Boire, Bain, Jouer, Caresser |
| `toys`, `species_toys`, `user_toys` | Jouets, listes par espèce (favori), jouets possédés |
| `foods`, `species_foods`, `user_food_inventory` | Nourritures, favorite/bonne/mauvaise par espèce, inventaire |
| `medicines` | Médicaments |

**Ajouter du contenu plus tard** (ex. un ara, un conure) : seulement des `INSERT`, dans une nouvelle migration numérotée.
**Avant la remise** : intégrer les migrations dans `db.sql` pour qu'une installation neuve se fasse en un seul import.

---

## 11. Dessins

- Oiseaux : **512 × 512** PNG transparent, même cadrage pour tous. Nom : `espece_etape_etat.png` (ex. `lovebird_bebe_neutre.png`) dans `res://images/oiseaux/`.
  - etape : `oisillon`, `bebe`, `juvenile`, `adulte` · etat : `content`, `neutre`, `triste`, `dort`, `malade`
  - Si un dessin manque, le jeu prend `espece_adulte_etat`, puis `espece_adulte_content`.
- Cartes d'adoption : `res://images/bird_species/lovebird.png`, `budgie.png`, `cockatiel.png`.
- Fonds : `fond_jour.png`, `fond_nuit.png` dans `res://images/fonds/` (1920 × 1080).
- Icônes : 128 × 128 PNG transparent.

---

## 12. Ordre de construction

1. ✅ Base de données
2. ✅ Inscription, connexion, déconnexion
3. ✅ Création de l'oiseau (cartes, nom, trousse de départ)
4. ✅ Règles du temps (stats, nuit, affection, maladie, âge) + tests
5. ✅ Actions (boire, bain, caresser, manger, jouer) et refus de l'oiseau
6. ✅ Écran du jeu dans Godot (barres, état, boutons, menus d'objets)
7. ⬜ Boutique et pièces
8. ⬜ Vétérinaire (médicament, visite gratuite, test d'ADN)
9. ⬜ Volière et déblocages
10. ⬜ Navigation entre les écrans, dessins, finitions, rapport

## Questions encore ouvertes
- Que débloque une graduation : variation au hasard, ordre fixe, ou selon la performance ?
- En convalescence : mêmes règles que malade, ou caresser permis de nouveau ?
- Hébergement en ligne : il doit supporter **Node + MySQL**.