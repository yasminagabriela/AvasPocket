# 🐦 AvasPocket

> Jeu web de compagnon virtuel où tu adoptes un oiseau et prends soin de lui en temps réel.

**Projet intégrateur — Programmation web 2**
Auteure : Yasmina Gabriela Cabrera

---

## Table des matières

- [Concept](#concept)
- [Les oiseaux](#les-oiseaux)
- [Besoins](#besoins)
- [Interactions](#interactions)
- [Événements et comportements](#événements-et-comportements)
- [Déroulement du jeu](#déroulement-du-jeu)
- [Gestion du temps](#gestion-du-temps)
- [Technologies](#technologies)
- [Installation](#installation)
- [Structure du projet](#structure-du-projet)

---

## Concept

Le joueur choisit un oiseau et doit s'en occuper : le nourrir, lui donner de l'eau, le garder propre et lui donner de l'affection. Le temps passe même quand le joueur n'est pas connecté. Si l'oiseau est négligé, son humeur et sa santé se détériorent. Avec assez d'affection, le joueur débloque la fin et peut accueillir son oiseau dans sa volière.

---

## Les oiseaux

### Attributs

| Attribut    | Description                                    |
|-------------|------------------------------------------------|
| Nom         | Choisi par le joueur                           |
| Âge         | Augmente avec le temps de jeu                  |
| Espèce      | `lovebird`, `budgie` (perruche) ou `cockatiel` |
| Variation   | Couleur ou motif du plumage                    |
| Statut      | État actuel (ex. content, affamé, malade, endormi) |

### Espèces

Au départ, une seule espèce est disponible. Les autres se débloquent au fil de la progression.

---

## Besoins

Chaque besoin est une jauge qui diminue avec le temps.

| Besoin     | Comment le remplir                    |
|------------|---------------------------------------|
| Bonheur    | Jouer, flatter, décorer la cage       |
| Faim       | Donner de la nourriture               |
| Soif       | Changer l'eau                         |
| Propreté   | Laver la cage, laisser l'oiseau se baigner |
| Affection  | Flatter, donner sa nourriture préférée |

---

## Interactions

Le joueur peut :

- **Flatter** son oiseau sur la tête
- **Nourrir** son oiseau (sa nourriture préférée donne un bonus)
- **Changer l'eau**
- **Laver la cage**
- **Décorer la cage**

---

## Événements et comportements

### Conséquences quand les besoins sont bas

| Besoin bas        | Conséquences |
|-------------------|--------------|
| **Bonheur**       | Mord → aucune interaction possible<br>Mauvaise humeur → perd des points d'affection<br>Perd ses plumes |
| **Faim / Soif**   | Mord → aucune interaction possible<br>Mauvaise humeur → perd des points d'affection<br>Peut tomber malade |
| **Propreté**      | Aura visible (sent mauvais)<br>Peut tomber malade |

### Comportements spontanés

L'oiseau peut, de lui-même :

- Prendre un bain
- Lancer sa nourriture et jouer avec
- Jouer avec ses jouets
- Demander de l'attention : il gazouille, bat des ailes et s'approche du joueur

---

## Déroulement du jeu

1. **Adoption** : le joueur reçoit un oiseau dont il choisit l'espèce parmi celles débloquées.
2. **Soins** : le joueur prend soin de son oiseau au quotidien.
3. **Fin** : après avoir atteint un certain niveau d'affection, le joueur débloque la fin :
   - l'oiseau rejoint sa **volière** ;
   - il s'ajoute à la **liste des oiseaux connus** ;
   - la **prochaine espèce** se débloque.

---

## Gestion du temps

- Le jeu avance en **temps réel** : même si le joueur ne touche pas à l'écran ou se déconnecte, les jauges continuent de baisser.
- Le cycle jour/nuit suit l'heure réelle : **la nuit, l'oiseau dort**.
- L'âge de l'oiseau n'est pas réaliste : **un oiseau dure environ 1 mois** de jeu.

---

## Technologies

- HTML
- Node.js + Express
- Base de données : _à compléter_

---

## Installation

```bash
# 1. Cloner le projet
git clone <url-du-depot>
cd AvasPocket_Game

# 2. Installer les dépendances
npm install

# 3. Lancer le serveur
node server.js
```

Ouvrir ensuite <http://localhost:3000/connexion.html>.

---

## Structure du projet

```
AvasPocket_Game/
├── API/            # Routes de l'API (connexion, index)
├── Database/       # Connexion et initialisation de la base de données
├── views/          # Pages HTML (connexion, inscription, index)
├── server.js       # Point d'entrée du serveur Express
└── package.json
```