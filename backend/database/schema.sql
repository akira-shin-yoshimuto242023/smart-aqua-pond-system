CREATE DATABASE IF NOT EXISTS aquapond_db;
USE aquapond_db;

CREATE TABLE IF NOT EXISTS sensor_readings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    temperature DECIMAL(4,1) NULL,
    ph_level DECIMAL(3,1) NULL,
    ammonia_level DECIMAL(4,2) NULL,
    feed_weight DECIMAL(5,2) NULL,
    status VARCHAR(20) DEFAULT 'NORMAL',
    water_level INT NULL,
    tds_ppm DECIMAL(8,2) NULL,
    turbidity_voltage DECIMAL(4,2) NULL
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


-- 1. The Raw Table (holds every second, but gets deleted daily)
-- We will reuse your `sensor_readings` table, but add a cleanup script later.

-- 2. The Minute Table (Averages every 60 seconds)
CREATE TABLE IF NOT EXISTS sensor_readings_minute (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    avg_temperature DECIMAL(4,1),
    avg_ph_level DECIMAL(3,1),
    avg_ammonia_level DECIMAL(4,2),
    avg_feed_weight DECIMAL(5,2),
    avg_tds_ppm DECIMAL(8,2),
    avg_turbidity_voltage DECIMAL(4,2),
    avg_water_level INT
);

-- 3. The Daily Table (Averages every 24 hours)
CREATE TABLE IF NOT EXISTS sensor_readings_daily (
    id INT AUTO_INCREMENT PRIMARY KEY,
    date DATE UNIQUE,
    avg_temperature DECIMAL(4,1),
    max_temperature DECIMAL(4,1),
    min_temperature DECIMAL(4,1),
    avg_ph_level DECIMAL(3,1),
    avg_ammonia_level DECIMAL(4,2)
);

-- Databases built before these columns existed need this once, because
-- CREATE TABLE IF NOT EXISTS never changes an existing table:
-- ALTER TABLE sensor_readings ADD COLUMN water_level INT NULL,
--   ADD COLUMN tds_ppm DECIMAL(8,2) NULL, ADD COLUMN turbidity_voltage DECIMAL(4,2) NULL;
ALTER TABLE sensor_readings 
ADD COLUMN water_level INT NULL,
ADD COLUMN tds_ppm DECIMAL(8,2) NULL,
ADD COLUMN turbidity_voltage DECIMAL(4,2) NULL;