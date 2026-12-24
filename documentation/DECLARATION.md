# Déclaration d'utilisation de l'IA




## Outils utilisés
- Claude (claude.ai) — aide pour conception de l'api entre godot et javascript
- Claude Code — CSS et fix des erreurs




## À quoi ils ont servi
- Expliquer des erreurs : explication des erreurs et les codes d'erreur, aide pour débogage
- Proposer une structure : proposer une structure mais au final j'ai du faire une structure rest API, donc j'ai utiliser l'IA pour m'aider à comprendre REST APIs et reconstruire les routes
- Écrire du code : aide pour le html et les routes avec du code non familier, aide avec godot GDSCRIPT car c'était la première fois que j'apprenais à coder avec!
- aide pour crée les fichiers sql





## Parties du projet où l'apport de l'IA est important

- Serveur : la structure REST (routes/, modeles/, outils/, regles/), le format des réponses,
  la gestion des erreurs et les transactions ont été écrits par Claude,
  à partir de mes routes de départ et de mes règles de jeu.

- Volière, médicaments dans la boutique, règle 403 : code écrit par Claude.

- Scripts SQL : les migrations, puis schema.sql et donnees.sql, faits à partir de mon db.sql.

- Godot : Api.gd, Portefeuille.gd, Noms.gd et boutique.gd écrits avec Claude ; oiseau.gd et
  creation_oiseau.gd en partie (code proposé par Claude, que j'ai tapé et adapté).




## Ce que j'ai fait moi-même
- conception dans godot des scènes et liens à l'api
- conception de l'application avec cette gigantesque base de donnée 0_0
- création des dessins 
- j'avais commencé certaines routes de l'api avec les bases mais après quand y'avais beaucoup de parties répétitives, j'ai demandé l'aide à un IA
- j'avais aussi coder certains test avec aide de l'ia pour comprendre les gametests dans le web (une leçon que j'ai apprise dans mes cours de jeux vidéos)
- code et répartition des modèles avec les routes car au débût tout était mixée ensemble