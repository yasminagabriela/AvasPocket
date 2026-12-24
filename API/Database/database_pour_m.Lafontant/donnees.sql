-- =====================================================
--  AvasPocket - 2/2 : les données de départ
--  À importer APRÈS schema.sql. Rend le jeu utilisable dès l'installation :
--  espèces et variations, activités, jouets, nourriture, médicament.
--  (Aucun joueur : on se crée un compte avec la page d'inscription.)
-- =====================================================

USE avaspocket;

-- -----------------------------------------------------
--  Starting data: species and their variations
-- -----------------------------------------------------
-- Final need = species need x variation need
INSERT INTO species (id, name, hunger_need, thirst_need, happiness_need, tidiness_need, affection_need) VALUES
  (1, 'Lovebird',  1.00, 1.00, 1.10, 1.00, 1.25),  -- very social: needs lots of attention
  (2, 'Budgie',    1.00, 1.00, 1.00, 1.00, 1.00),  -- the reference bird
  (3, 'Cockatiel', 1.15, 1.10, 1.00, 1.10, 1.10);  -- bigger: eats more, makes more mess (dust)

-- One starter variation for the lovebird and the cockatiel.
-- The budgie (Green) is unlocked by the player's first graduation (see routes/voliere.js).
INSERT INTO species_variations (species_id, name, is_starter) VALUES
  (1, 'Green',     TRUE),
  (1, 'Lutino',    FALSE),
  (1, 'Blue',      FALSE),
  (2, 'Green',     FALSE),  -- unlocked by the first graduation
  (2, 'Blue',      FALSE),
  (2, 'Yellow',    FALSE),
  (2, 'White',     FALSE),
  (3, 'Grey',      TRUE),
  (3, 'Lutino',    FALSE),
  (3, 'Pied',      FALSE),
  (3, 'Whiteface', FALSE);

-- English budgie: bigger (hungrier) but calmer (bonds more easily)
INSERT INTO species_variations (species_id, name, is_starter, hunger_need, affection_need) VALUES
  (2, 'English', FALSE, 1.25, 0.75);

-- -----------------------------------------------------
--  Starting data: activities, toys and each species' toy list
-- -----------------------------------------------------
INSERT INTO activities (id, name, stat, gain, uses) VALUES
  (1, 'Eating',   'hunger',    1, 'food'),  -- real gain comes from the food chosen
  (2, 'Drinking', 'thirst',    1, 'none'),  -- water is free
  (3, 'Bathing',  'tidiness',  1, 'none'),
  (4, 'Playing',  'happiness', 1, 'toy'),
  (5, 'Petting',  'happiness', 1, 'none');

INSERT INTO toys (id, name, price) VALUES
  (1, 'Bell',          15),
  (2, 'Wooden Beads',  20),
  (3, 'Swing',         20),
  (4, 'Ladder',        15),
  (5, 'Shredding toy', 25),
  (6, 'Foraging ball', 20),
  (7, 'Music box',     30);

-- species: 1 = Lovebird, 2 = Budgie, 3 = Cockatiel
INSERT INTO species_toys (species_id, toy_id, is_favorite) VALUES
  -- Lovebird: favorite = Shredding toy
  (1, 5, TRUE),
  (1, 3, FALSE),
  (1, 4, FALSE),
  (1, 6, FALSE),
  -- Budgie: favorite = Bell
  (2, 1, TRUE),
  (2, 2, FALSE),
  (2, 4, FALSE),
  (2, 3, FALSE),
  -- Cockatiel: favorite = Music box
  (3, 7, TRUE),
  (3, 1, FALSE),
  (3, 3, FALSE),
  (3, 6, FALSE);

-- -----------------------------------------------------
--  Starting data: foods and which species they suit
-- -----------------------------------------------------
INSERT INTO foods (id, name, category, hunger_gain, happiness_gain, price) VALUES
  (1, 'Seed mix',      'seeds',     2, 0, 5),
  (2, 'Small pellets', 'pellets',   2, 0, 8),
  (3, 'Large pellets', 'pellets',   2, 0, 8),   -- for big birds (macaw, ...) added later
  (4, 'Millet spray',  'treat',     1, 2, 10),
  (5, 'Apple',         'fruit',     1, 1, 6),
  (6, 'Banana',        'fruit',     1, 1, 6),
  (7, 'Carrot',        'vegetable', 1, 0, 4),
  (8, 'Broccoli',      'vegetable', 1, 0, 4),
  (9, 'Lettuce',       'vegetable', 1, 0, 4);

-- Small birds share the same diet: pellets, veggies and fruit are good,
-- large pellets are bad (too big). No row = okay (seed mix, millet).
INSERT INTO species_foods (species_id, food_id, suitability) VALUES
  (1, 2, 'good'), (1, 5, 'good'), (1, 6, 'good'), (1, 7, 'good'), (1, 8, 'good'), (1, 3, 'bad'),
  (2, 2, 'good'), (2, 5, 'good'), (2, 6, 'good'), (2, 7, 'good'), (2, 8, 'good'), (2, 3, 'bad'),
  (3, 2, 'good'), (3, 5, 'good'), (3, 6, 'good'), (3, 7, 'good'), (3, 8, 'good'), (3, 3, 'bad');

-- Favorite foods: they feed AND make the bird happy (+1 happiness)
-- (Apple and Broccoli were 'good' above: they become 'favorite' for these species)
INSERT INTO species_foods (species_id, food_id, suitability) VALUES
  (2, 4, 'favorite'),                       -- Budgie: millet spray
  (1, 9, 'favorite'), (1, 5, 'favorite'),   -- Lovebird: lettuce and apple
  (3, 4, 'favorite'), (3, 8, 'favorite')    -- Cockatiel: millet spray and broccoli
ON DUPLICATE KEY UPDATE suitability = 'favorite';

-- -----------------------------------------------------
--  Starting data: medicine
-- -----------------------------------------------------
INSERT INTO medicines (id, name, price, cure_hours) VALUES
  (1, 'Bird medicine', 30, 3);
