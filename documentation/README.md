# AvasPocket

> Jeu web de compagnon virtuel où tu adoptes un oiseau et prends soin de lui en temps réel.

**Projet intégrateur — Programmation web 2**
Auteure : Yasmina Gabriela Cabrera

---

## Table des matières

- [Concept](#concept)
- [Comment on joue](#comment-on-joue)
- [Technologies](#technologies)
- [Installation](#installation)
- [Réglages pour tester](#réglages-pour-tester)
- [Les écrans](#les-écrans)
- [Structure du projet](#structure-du-projet)
- [Documentation](#documentation)

---

## Concept

Le joueur adopte un oiseau et doit s'en occuper : le nourrir, lui donner de l'eau, le garder propre et le rendre heureux. Le temps passe même quand le joueur n'est pas connecté : si l'oiseau est négligé, son humeur baisse et il peut tomber malade.

L'oiseau a **le droit de refuser** : il ne mange pas ce qui est mauvais pour lui, refuse ce dont il n'a pas besoin, et mord si on le caresse quand il est malade. Le joueur doit l'observer pour découvrir ses nourritures et son jouet préférés.

Quand l'oiseau devient adulte, qu'il a toute son affection et qu'il est en santé, il **gradue** et rejoint la **volière** du joueur. La première graduation débloque une nouvelle espèce : la perruche.

---

## Comment on joue

### Les oiseaux

| Espèce | Disponible | Particularité |
|---|---|---|
| Inséparable (*Lovebird*) | Dès le départ | Très sociable : a besoin de beaucoup d'attention |
| Calopsitte (*Cockatiel*) | Dès le départ | Plus grosse : mange plus et se salit plus vite |
| Perruche (*Budgie*) | Après la première graduation | L'oiseau de référence |

### Les besoins (de 0 à 5)

| Besoin | Comment le remplir |
|---|---|
| Faim | Manger (une nourriture de l'inventaire) |
| Soif | Boire (l'eau est gratuite) |
| Bonheur | Jouer, caresser, manger sa nourriture préférée |
| Propreté | Prendre un bain |
| Affection | Jamais directement : elle monte quand l'oiseau est bien soigné jour après jour |

### Le temps

- Le jeu avance en **temps réel** : les besoins baissent même quand le joueur est déconnecté. Le serveur calcule le temps écoulé à chaque visite.
- Le cycle jour/nuit suit l'heure du joueur (son fuseau horaire) : **de 21 h à 7 h, l'oiseau dort** et ses besoins baissent moins vite.
- Un oiseau devient adulte après **20 jours** de jeu.
- Si un besoin vital reste à 0 trop longtemps, l'oiseau **tombe malade**. Il faut lui donner un médicament pour qu'il guérisse.

### Les pièces et la boutique de Milo

- Chaque joueur commence avec **50 pièces**. Chaque soin accepté par l'oiseau rapporte **+2 pièces**, et une graduation **+100**.
- Chez **Milo**, on achète de la nourriture, des jouets (gardés pour toujours) et des médicaments.

---

## Technologies

| Partie | Technologie |
|---|---|
| Serveur et API REST | Node.js, Express 5, express-session, bcryptjs |
| Base de données | MySQL / MariaDB (XAMPP), avec mysql2 |
| Site web | HTML, CSS, JavaScript |
| Jeu | Godot 4.7 (GDScript), exporté pour le web |
| Tests | `node:test` (les règles du jeu) |

---

## Installation

### Prérequis

- **Node.js 20.6 ou plus récent** (pour l'option `--env-file`)
- **XAMPP** (ou un autre serveur MySQL / MariaDB)

### Étapes

1. **Récupérer le projet et installer les dépendances**

   ```bash
   git clone https://github.com/yasminagabriela/AvasPocket
   cd avaspocket
   npm install
   ```

2. **Créer la base de données.** Démarrer **MySQL** dans XAMPP, puis importer **dans cet ordre** (phpMyAdmin, onglet *Importer*) :
   1. `API/Database/schema.sql` : crée la base `avaspocket` et ses tables ;
   2. `API/Database/donnees.sql` : ajoute les données de départ (espèces, jouets, nourriture, médicament).

   Ou en ligne de commande :

   ```bash
   mysql -u root < API/Database/schema.sql
   mysql -u root < API/Database/donnees.sql
   ```

   ⚠️ `schema.sql` efface la base `avaspocket` si elle existe déjà.

3. **Créer le fichier `.env`.** Copier `.env.example` vers `.env`, puis remplir `SESSION_SECRET` avec une longue chaîne au hasard :

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Avec XAMPP par défaut (`root` sans mot de passe), les autres valeurs peuvent rester telles quelles.

4. **Lancer le serveur**

   ```bash
   npm start
   ```

5. Ouvrir <http://localhost:3000>, **créer un compte**, puis cliquer sur **Jouer**.

### Commandes

| Commande | Rôle |
|---|---|
| `npm start` | Lance le serveur |
| `npm run dev` | Lance le serveur et le redémarre à chaque modification |
| `npm test` | Lance les tests des règles du jeu |

---

## Réglages pour tester

Dans le fichier `.env` (redémarrer le serveur après un changement) :

| Réglage | Effet |
|---|---|
| `VITESSE_TEMPS=60` | 1 minute réelle = 1 heure de jeu : les besoins baissent assez vite pour le voir (1 = temps réel) |
| `NUIT=off` | Jamais de nuit : on peut jouer le soir pendant les tests |

---

## Les écrans

| Écran | Adresse |
|---|---|
| Connexion | `/connexion.html` |
| Inscription | `/inscription.html` |
| Accueil | `/` |
| Mon compte (modifier, supprimer son compte) | `/compte.html` |
| Ma volière (les oiseaux gradués) | `/voliere.html` |
| Le jeu : adoption, oiseau, boutique de Milo | `/game/` |
| Page introuvable | toute autre adresse |

---

## Structure du projet

```
avaspocket/
├── API/
│   ├── routes/        # Un routeur par ressource (joueurs, session, oiseaux, achats, volière...)
│   ├── modeles/       # Accès aux données partagé (oiseau, pièces, catalogue)
│   ├── regles/        # Règles du jeu et validation (sans SQL), avec leurs tests
│   ├── outils/        # Format des réponses, session
│   └── Database/      # Connexion, transactions, schema.sql, donnees.sql
├── public/
│   ├── views/         # Site web : pages HTML, CSS, JavaScript (api.js), images
│   └── game/          # Le jeu Godot exporté pour le web
├── documentation/     # README.md, Conception.md, DECLARATION.md
├── Conception.md      # Le document de conception (règles, API, base de données)
├── server.js          # Point d'entrée du serveur Express
├── .env.example       # Modèle du fichier .env (le vrai .env n'est pas dans le dépôt)
└── package.json
```

---

## Documentation

- **[Conception.md](../Conception.md)** : toutes les règles du jeu, les routes de l'API, la base de données, et comment chaque exigence du projet s'applique au jeu.
- **[DECLARATION.md](DECLARATION.md)** : la déclaration d'utilisation de l'IA.




## Fonctionnalités clés

- **Comptes joueurs** : inscription, connexion, modification et suppression de son compte (page *Mon compte*).
- **Adoption** d'un oiseau parmi les espèces disponibles (inséparable, calopsitte ; la perruche se débloque).
- **Soins en temps réel** : nourrir, abreuver, baigner, caresser, faire jouer. Les besoins baissent même quand le joueur est déconnecté, et le serveur calcule le temps écoulé.
- **L'oiseau a le droit de refuser** : ce dont il n'a pas besoin, ce qui est mauvais pour lui, et il mord si on le caresse quand il est malade. Le joueur découvre ses nourritures et son jouet préférés en essayant.
- **Jour et nuit** selon le fuseau horaire du joueur : la nuit, l'oiseau dort.
- **Affection, maladie et médicaments** : un oiseau bien soigné s'attache ; un oiseau négligé tombe malade et doit être soigné.
- **Pièces et boutique de Milo** : chaque soin accepté rapporte des pièces, qu'on dépense en nourriture, jouets et médicaments.
- **Graduation et volière** : un oiseau adulte, en santé et plein d'affection rejoint la volière, débloque la perruche, et reste dans l'historique du joueur.
- **API REST** : un routeur par ressource, des réponses JSON au format constant, la validation de chaque champ, et des règles d'autorisation (on ne soigne que son propre oiseau).