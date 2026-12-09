require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../src/config/database");

const schemaPath = path.join(__dirname, "../database/schema.sql");

const READING_COLUMNS = {
  temperature: "DECIMAL(4,1)",
  ph_level: "DECIMAL(3,1)",
  ammonia_level: "DECIMAL(4,2)",
  feed_weight: "DECIMAL(5,2)",
  water_level: "INT",
  tds_ppm: "DECIMAL(8,2)",
  turbidity_voltage: "DECIMAL(4,2)",
};

const MINUTE_COLUMNS = {
  avg_tds_ppm: "DECIMAL(8,2)",
  avg_turbidity_voltage: "DECIMAL(4,2)",
  avg_water_level: "INT",
};

// Demo rows for a new database only, so a repeated migrate run never adds
// duplicate fish records.
const DEMO_FISH = [
  ["Betta fish", "Halfmoon", "Alive", "2026-08-14 09:15:00", null, null, 4],
  ["Betta fish", "Crowntail", "Alive", "2026-08-14 09:20:00", null, null, 3],
  ["Betta fish", "Plakat", "Sold", "2026-07-02 10:05:00", null, null, 5],
  ["Betta fish", "Veiltail", "Dead", "2026-06-18 11:40:00", "2026-08-30 07:25:00", "Bacterial fin rot", 2],
  ["Betta fish", "Double Tail", "Alive", "2026-10-05 14:00:00", null, null, 4],
  ["Goldfish", "Common", "Alive", "2026-05-21 08:00:00", null, null, 145],
  ["Goldfish", "Fantail", "Alive", "2026-06-09 09:30:00", null, null, 92],
  ["Goldfish", "Oranda", "Alive", "2026-07-27 10:45:00", null, null, 118],
  ["Goldfish", "Ryukin", "Dead", "2026-04-15 08:20:00", "2026-09-02 06:50:00", "Swim bladder disease", 76],
  ["Goldfish", "Comet", "Sold", "2026-09-30 13:10:00", null, null, 63],
];

// schema.sql is the single source of truth for the database. The CREATE DATABASE
// and USE lines are skipped because the pool is already bound to DB_NAME and the
// app user may not be allowed to create databases.
function readStatements() {
  return fs
    .readFileSync(schemaPath, "utf8")
    .replace(/^\s*--.*$/gm, "")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean)
    .filter((statement) => !/^CREATE\s+DATABASE/i.test(statement))
    .filter((statement) => !/^USE\s+/i.test(statement));
}

async function tableColumns(table) {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME, IS_NULLABLE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return new Map(rows.map((row) => [row.COLUMN_NAME, row.IS_NULLABLE]));
}

// CREATE TABLE IF NOT EXISTS does not change tables created by an older version.
async function updateExistingTables() {
  const schedule = await tableColumns("feed_schedule");
  if (!schedule.has("interval_hours")) {
    await pool.execute(
      "ALTER TABLE feed_schedule ADD COLUMN interval_hours INT NOT NULL DEFAULT 24 AFTER amount_grams"
    );
  }
  if (!schedule.has("last_run_at")) {
    await pool.execute(
      "ALTER TABLE feed_schedule ADD COLUMN last_run_at DATETIME NULL AFTER last_run_date"
    );
  }

  const fish = await tableColumns("fish_inventory");
  if (!fish.has("category")) {
    await pool.execute("ALTER TABLE fish_inventory ADD COLUMN category VARCHAR(50) NULL AFTER species");
  }

  // A board may only carry some probes, so an absent value is stored as NULL.
  const readings = await tableColumns("sensor_readings");
  for (const [column, type] of Object.entries(READING_COLUMNS)) {
    if (!readings.has(column)) {
      await pool.execute(`ALTER TABLE sensor_readings ADD COLUMN ${column} ${type} NULL`);
    } else if (readings.get(column) === "NO") {
      await pool.execute(`ALTER TABLE sensor_readings MODIFY ${column} ${type} NULL`);
    }
  }

  const minute = await tableColumns("sensor_readings_minute");
  for (const [column, type] of Object.entries(MINUTE_COLUMNS)) {
    if (!minute.has(column)) {
      await pool.execute(`ALTER TABLE sensor_readings_minute ADD COLUMN ${column} ${type} NULL`);
    }
  }
}

async function seedDemoFish() {
  const [rows] = await pool.query("SELECT COUNT(*) AS total FROM fish_inventory");
  if (Number(rows[0].total) > 0) return;
  await pool.query(
    "INSERT INTO fish_inventory (species, category, status, date_added, date_deceased, cause_of_death, estimated_weight_grams) VALUES ?",
    [DEMO_FISH]
  );
  console.log(`Seeded ${DEMO_FISH.length} demo fish records.`);
}

async function migrate() {
  const statements = readStatements();

  for (const statement of statements) {
    await pool.query(statement);
  }
  await updateExistingTables();
  await seedDemoFish();

  console.log(`Database schema ready (${statements.length} statements applied from schema.sql).`);
}

migrate()
  .catch((error) => {
    console.error("Could not prepare the database schema:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
