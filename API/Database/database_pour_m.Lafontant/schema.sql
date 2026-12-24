-- =====================================================
--  AvasPocket - 1/2 : la structure (les tables)
--  Installation, dans l'ordre :
--    1. schema.sql   (ce fichier : crée la base et les tables)
--    2. donnees.sql  (les données de départ : espèces, jouets, nourriture...)
--  phpMyAdmin : onglet Importer, ou :  mysql -u root < API/Database/schema.sql
--  ATTENTION : la base est effacée puis recréée (toutes les données sont perdues).
--  Les migrations 002 à 005 sont déjà incluses ici.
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

  hunger           DECIMAL(4,2)      NOT NULL DEFAULT 5,  -- nombre à virgule : baisse un peu à chaque minute
  thirst           DECIMAL(4,2)      NOT NULL DEFAULT 5,  -- nombre à virgule : baisse un peu à chaque minute
  affection        DECIMAL(4,2)      NOT NULL DEFAULT 0,  -- earned over time by keeping the other stats high (calculated by the backend)
  happiness        DECIMAL(4,2)      NOT NULL DEFAULT 5,  -- nombre à virgule : baisse un peu à chaque minute
  tidiness         DECIMAL(4,2)      NOT NULL DEFAULT 5,  -- nombre à virgule : baisse un peu à chaque minute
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
  suitability ENUM('favorite', 'good', 'bad') NOT NULL,  -- favorite : nourrit et rend heureux ; bad : refusée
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
--  Medicine inventory (bought in the shop, used on a sick bird)
-- -----------------------------------------------------
CREATE TABLE user_medicine_inventory (
  user_id     INT UNSIGNED      NOT NULL,
  medicine_id TINYINT UNSIGNED  NOT NULL,
  quantity    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, medicine_id),
  CONSTRAINT fk_med_inventory_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,  -- deleting a player deletes their inventory
  CONSTRAINT fk_med_inventory_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines (id) ON DELETE CASCADE
) ENGINE=InnoDB;
