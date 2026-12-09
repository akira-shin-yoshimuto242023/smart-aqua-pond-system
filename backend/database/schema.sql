CREATE DATABASE IF NOT EXISTS aquapond_db;
USE aquapond_db;

CREATE TABLE IF NOT EXISTS sensor_readings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    temperature DECIMAL(4,1) NULL,
    ph_level DECIMAL(3,1) NULL,
    ammonia_level DECIMAL(4,2) NULL,
    feed_weight DECIMAL(5,2) NULL,
    status VARCHAR(20) DEFAULT 'NORMAL'
);

CREATE TABLE IF NOT EXISTS sensor_calibrations (
    sensor_key VARCHAR(30) PRIMARY KEY,
    scale DECIMAL(12,6) NOT NULL DEFAULT 1.000000,
    offset DECIMAL(12,6) NOT NULL DEFAULT 0.000000,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO sensor_calibrations (sensor_key, scale, offset) VALUES
    ('temperature', 1.000000, 0.000000),
    ('ph_level', 1.000000, 0.000000),
    ('ammonia_level', 1.000000, 0.000000),
    ('feed_weight', 1.000000, 0.000000);

CREATE TABLE IF NOT EXISTS ai_alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    alert_type VARCHAR(50) NOT NULL,
    species VARCHAR(50) NOT NULL,
    image_path VARCHAR(255),
    probable_cause VARCHAR(255),
    is_resolved BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS fish_inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    species VARCHAR(50) NOT NULL,
    category VARCHAR(50) NULL,
    status ENUM('Alive', 'Dead', 'Sold') DEFAULT 'Alive',
    date_added DATETIME DEFAULT CURRENT_TIMESTAMP,
    date_deceased DATETIME,
    cause_of_death VARCHAR(255),
    estimated_weight_grams INT
);

-- Seed data: 5 Betta fish + 5 Goldfish
INSERT INTO fish_inventory
    (species, category, status, date_added, date_deceased, cause_of_death, estimated_weight_grams)
VALUES
    -- Betta fish (Betta splendens) - 2-5 g typical adult weight
    ('Betta fish', 'Halfmoon',   'Alive', '2026-08-14 09:15:00', NULL,                  NULL,                              4),
    ('Betta fish', 'Crowntail',  'Alive', '2026-08-14 09:20:00', NULL,                  NULL,                              3),
    ('Betta fish', 'Plakat',     'Sold',  '2026-07-02 10:05:00', NULL,                  NULL,                              5),
    ('Betta fish', 'Veiltail',   'Dead',  '2026-06-18 11:40:00', '2026-08-30 07:25:00', 'Bacterial fin rot',               2),
    ('Betta fish', 'Double Tail','Alive', '2026-10-05 14:00:00', NULL,                  NULL,                              4),

    -- Goldfish (Carassius auratus) - 40-160 g depending on variety/age
    ('Goldfish',   'Common',     'Alive', '2026-05-21 08:00:00', NULL,                  NULL,                            145),
    ('Goldfish',   'Fantail',    'Alive', '2026-06-09 09:30:00', NULL,                  NULL,                             92),
    ('Goldfish',   'Oranda',     'Alive', '2026-07-27 10:45:00', NULL,                  NULL,                            118),
    ('Goldfish',   'Ryukin',     'Dead',  '2026-04-15 08:20:00', '2026-09-02 06:50:00', 'Swim bladder disease',           76),
    ('Goldfish',   'Comet',      'Sold',  '2026-09-30 13:10:00', NULL,                  NULL,                             63);

CREATE TABLE IF NOT EXISTS feed_inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    date DATE DEFAULT (CURRENT_DATE),
    feed_added_kg DECIMAL(5,2) NOT NULL,
    feed_consumed_kg DECIMAL(5,2) DEFAULT 0.00,
    current_stock_kg DECIMAL(5,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS feed_schedule (
    id INT PRIMARY KEY,
    feed_time TIME NOT NULL,
    amount_grams INT NOT NULL,
    interval_hours INT NOT NULL DEFAULT 24,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_date DATE NULL,
    last_run_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS device_controls (
    device_key VARCHAR(30) PRIMARY KEY,
    label VARCHAR(50) NOT NULL,
    is_on BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO device_controls (device_key, label, is_on) VALUES
    ('inlet_pump', 'Inlet pump', FALSE),
    ('outlet_pump', 'Outlet pump', FALSE),
    ('fans', 'Fans', FALSE),
    ('peristaltic_actuator', 'Peristaltic actuator', FALSE);

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'farmer') DEFAULT 'admin'
);

-- Create the admin password hash using: npm run set-admin
-- Do not insert a plaintext password or a placeholder hash.