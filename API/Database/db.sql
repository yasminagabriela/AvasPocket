-- =====================================================
--  AvasPocket - database initialization
--  Import in phpMyAdmin (Import tab) or run with:
--    mysql -u root < Database/db.sql
--  WARNING: this drops and recreates the database (all data is erased).
-- =====================================================

DROP DATABASE IF EXISTS avaspocket;
CREATE DATABASE avaspocket
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE avaspocket;

-- -----------------------------------------------------
--  Users (player accounts)
-- -----------------------------------------------------
CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(30)  NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,  -- store a bcrypt hash, NEVER the plain password
  coins         INT UNSIGNED NOT NULL DEFAULT 50,  -- money for the shop
  last_daily_reward DATE     NULL,                 -- last day the daily coins were given
  last_free_vet DATETIME     NULL,                 -- last free emergency vet visit (allowed once every 7 days)
  timezone      VARCHAR(64)  NOT NULL DEFAULT 'America/Toronto',  -- IANA name from the browser, for day/night
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Species (lovebird, budgie, cockatiel, ...)
-- -----------------------------------------------------
CREATE TABLE species (
  id   TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(30)      NOT NULL,
  -- Needs: 1.00 = normal, higher = needier (stat drops faster), lower = calmer/easier
  hunger_need    DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  thirst_need    DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  happiness_need DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  tidiness_need  DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  affection_need DECIMAL(3,2) NOT NULL DEFAULT 1.00,  -- lower = bonds more easily with the player
  PRIMARY KEY (id),
  UNIQUE KEY uq_species_name (name)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Variations of a species (color mutations)
--  Each variation belongs to exactly one species.
-- -----------------------------------------------------
CREATE TABLE species_variations (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  species_id TINYINT UNSIGNED  NOT NULL,
  name       VARCHAR(30)       NOT NULL,
  is_starter BOOLEAN           NOT NULL DEFAULT FALSE,  -- TRUE = every new player can pick it
  -- Variation needs multiply the species needs (e.g. English budgie: bigger and calmer)
  -- Needs: 1.00 = normal, higher = needier (stat drops faster), lower = calmer/easier
  hunger_need    DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  thirst_need    DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  happiness_need DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  tidiness_need  DECIMAL(3,2) NOT NULL DEFAULT 1.00,
  affection_need DECIMAL(3,2) NOT NULL DEFAULT 1.00,  -- lower = bonds more easily with the player
  PRIMARY KEY (id),
  UNIQUE KEY uq_variation_name (species_id, name),
  UNIQUE KEY uq_variation_species (id, species_id),  -- lets birds check variation matches species
  CONSTRAINT fk_variation_species
    FOREIGN KEY (species_id) REFERENCES species (id)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Birds (one row per pet, linked to its owner)
--  All stats go from 0 to 5, where 5 = best
--  (hunger 5 = full, thirst 5 = not thirsty, tidiness 5 = clean).
-- -----------------------------------------------------
CREATE TABLE birds (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  user_id          INT UNSIGNED      NOT NULL,
  name             VARCHAR(30)       NOT NULL,
  gender           ENUM('male', 'female', 'unknown') NOT NULL DEFAULT 'unknown',
  species_id       TINYINT UNSIGNED  NOT NULL,
  variation_id     SMALLINT UNSIGNED NOT NULL,

  hunger           TINYINT UNSIGNED  NOT NULL DEFAULT 5,
  thirst           TINYINT UNSIGNED  NOT NULL DEFAULT 5,
  affection        TINYINT UNSIGNED  NOT NULL DEFAULT 0,  -- earned over time by keeping the other stats high (calculated by the backend)
  happiness        TINYINT UNSIGNED  NOT NULL DEFAULT 5,
  tidiness         TINYINT UNSIGNED  NOT NULL DEFAULT 5,
  stats_updated_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- used to lower stats over time

  health_status    ENUM('healthy', 'sick', 'recovering') NOT NULL DEFAULT 'healthy',  -- sick = lethargic
  neglected_since  DATETIME          NULL,  -- when hunger, thirst or happiness hit 0 (NULL = none at 0)
  sick_since       DATETIME          NULL,
  recovery_ends_at DATETIME          NULL,  -- set when medicine is given; healthy again after this

  created_at       DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- birth date: age is calculated from it
  status           ENUM('active', 'aviary') NOT NULL DEFAULT 'active',  -- 'aviary' = graduated, stats frozen
  graduated_at     DATETIME          NULL,  -- when it moved to the aviary
  PRIMARY KEY (id),
  KEY idx_birds_user (user_id),
  KEY idx_birds_user_status (user_id, status),

  CONSTRAINT fk_birds_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,  -- deleting a user deletes their birds
  CONSTRAINT fk_birds_species
    FOREIGN KEY (species_id) REFERENCES species (id),
  CONSTRAINT fk_birds_variation
    FOREIGN KEY (variation_id, species_id)
    REFERENCES species_variations (id, species_id),  -- a budgie can't get a cockatiel variation

  CONSTRAINT chk_hunger    CHECK (hunger    BETWEEN 0 AND 5),
  CONSTRAINT chk_thirst    CHECK (thirst    BETWEEN 0 AND 5),
  CONSTRAINT chk_affection CHECK (affection BETWEEN 0 AND 5),
  CONSTRAINT chk_happiness CHECK (happiness BETWEEN 0 AND 5),
  CONSTRAINT chk_tidiness  CHECK (tidiness  BETWEEN 0 AND 5)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Variations each player has unlocked (beyond the starters)
--  A row is added when a bird graduates to the aviary.
-- -----------------------------------------------------
CREATE TABLE user_unlocks (
  user_id             INT UNSIGNED      NOT NULL,
  variation_id        SMALLINT UNSIGNED NOT NULL,
  unlocked_by_bird_id INT UNSIGNED      NULL,  -- the bird whose graduation unlocked it
  unlocked_at         DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, variation_id),
  CONSTRAINT fk_unlock_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_unlock_variation
    FOREIGN KEY (variation_id) REFERENCES species_variations (id) ON DELETE CASCADE,
  CONSTRAINT fk_unlock_bird
    FOREIGN KEY (unlocked_by_bird_id) REFERENCES birds (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Care activities: each one raises one stat
--  (affection is not here: the backend raises it when the other stats are high)
-- -----------------------------------------------------
CREATE TABLE activities (
  id    TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name  VARCHAR(30)      NOT NULL,
  stat  ENUM('hunger', 'thirst', 'happiness', 'tidiness') NOT NULL,  -- the stat it raises
  gain  TINYINT UNSIGNED NOT NULL DEFAULT 1,
  uses  ENUM('none', 'toy', 'food') NOT NULL DEFAULT 'none',  -- playing needs a toy, eating needs a food
  PRIMARY KEY (id),
  UNIQUE KEY uq_activities_name (name)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Toys
-- -----------------------------------------------------
CREATE TABLE toys (
  id    SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name  VARCHAR(40)       NOT NULL,
  price SMALLINT UNSIGNED NOT NULL,  -- in coins, bought once and kept forever
  PRIMARY KEY (id),
  UNIQUE KEY uq_toys_name (name)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Which toys each species can play with, and its favorite
--  (keep exactly ONE is_favorite = TRUE per species)
-- -----------------------------------------------------
CREATE TABLE species_toys (
  species_id  TINYINT UNSIGNED  NOT NULL,
  toy_id      SMALLINT UNSIGNED NOT NULL,
  is_favorite BOOLEAN           NOT NULL DEFAULT FALSE,
  PRIMARY KEY (species_id, toy_id),
  CONSTRAINT fk_species_toys_species
    FOREIGN KEY (species_id) REFERENCES species (id) ON DELETE CASCADE,
  CONSTRAINT fk_species_toys_toy
    FOREIGN KEY (toy_id) REFERENCES toys (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Foods sold in the shop
-- -----------------------------------------------------
CREATE TABLE foods (
  id             SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(40)       NOT NULL,
  category       ENUM('seeds', 'pellets', 'fruit', 'vegetable', 'treat') NOT NULL,
  hunger_gain    TINYINT UNSIGNED  NOT NULL DEFAULT 1,
  happiness_gain TINYINT UNSIGNED  NOT NULL DEFAULT 0,  -- treats and tasty foods also cheer the bird up
  price          SMALLINT UNSIGNED NOT NULL,            -- in coins
  PRIMARY KEY (id),
  UNIQUE KEY uq_foods_name (name)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Which foods are good or bad for each species
--  (no row = okay: normal effect). The backend applies the bonus/penalty.
-- -----------------------------------------------------
CREATE TABLE species_foods (
  species_id  TINYINT UNSIGNED  NOT NULL,
  food_id     SMALLINT UNSIGNED NOT NULL,
  suitability ENUM('good', 'bad') NOT NULL,
  PRIMARY KEY (species_id, food_id),
  CONSTRAINT fk_species_foods_species
    FOREIGN KEY (species_id) REFERENCES species (id) ON DELETE CASCADE,
  CONSTRAINT fk_species_foods_food
    FOREIGN KEY (food_id) REFERENCES foods (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Foods each player has bought and not used yet
-- -----------------------------------------------------
CREATE TABLE user_food_inventory (
  user_id  INT UNSIGNED      NOT NULL,
  food_id  SMALLINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, food_id),
  CONSTRAINT fk_inventory_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_inventory_food
    FOREIGN KEY (food_id) REFERENCES foods (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Toys each player has bought (kept forever, unlike food)
-- -----------------------------------------------------
CREATE TABLE user_toys (
  user_id      INT UNSIGNED      NOT NULL,
  toy_id       SMALLINT UNSIGNED NOT NULL,
  purchased_at DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, toy_id),
  CONSTRAINT fk_user_toys_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_toys_toy
    FOREIGN KEY (toy_id) REFERENCES toys (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Medicines sold in the shop (used right away when bought)
-- -----------------------------------------------------
CREATE TABLE medicines (
  id          TINYINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name        VARCHAR(40)       NOT NULL,
  price       SMALLINT UNSIGNED NOT NULL,
  cure_hours  TINYINT UNSIGNED  NOT NULL,  -- how long the recovery takes
  PRIMARY KEY (id),
  UNIQUE KEY uq_medicines_name (name)
) ENGINE=InnoDB;

-- -----------------------------------------------------
--  Starting data: species and their variations
-- -----------------------------------------------------
-- Final need = species need x variation need
INSERT INTO species (id, name, hunger_need, thirst_need, happiness_need, tidiness_need, affection_need) VALUES
  (1, 'Lovebird',  1.00, 1.00, 1.10, 1.00, 1.25),  -- very social: needs lots of attention
  (2, 'Budgie',    1.00, 1.00, 1.00, 1.00, 1.00),  -- the reference bird
  (3, 'Cockatiel', 1.15, 1.10, 1.00, 1.10, 1.10);  -- bigger: eats more, makes more mess (dust)

-- One starter variation per species; the others must be unlocked
INSERT INTO species_variations (species_id, name, is_starter) VALUES
  (1, 'Green',     TRUE),
  (1, 'Lutino',    FALSE),
  (1, 'Blue',      FALSE),
  (2, 'Green',     TRUE),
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
  (8, 'Broccoli',      'vegetable', 1, 0, 4);

-- Small birds share the same diet: pellets, veggies and fruit are good,
-- large pellets are bad (too big). No row = okay (seed mix, millet).
INSERT INTO species_foods (species_id, food_id, suitability) VALUES
  (1, 2, 'good'), (1, 5, 'good'), (1, 6, 'good'), (1, 7, 'good'), (1, 8, 'good'), (1, 3, 'bad'),
  (2, 2, 'good'), (2, 5, 'good'), (2, 6, 'good'), (2, 7, 'good'), (2, 8, 'good'), (2, 3, 'bad'),
  (3, 2, 'good'), (3, 5, 'good'), (3, 6, 'good'), (3, 7, 'good'), (3, 8, 'good'), (3, 3, 'bad');

-- -----------------------------------------------------
--  Starting data: medicine
-- -----------------------------------------------------
INSERT INTO medicines (id, name, price, cure_hours) VALUES
  (1, 'Bird medicine', 30, 3);