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

  const calibrations = await tableColumns("sensor_calibrations");
  const redundant = ["label", "unit"].filter((column) => calibrations.has(column));
  if (redundant.length) {
    await pool.execute(
      `ALTER TABLE sensor_calibrations DROP COLUMN ${redundant.join(", DROP COLUMN ")}`
    );
  }
}

async function migrate() {
  const statements = readStatements();

  for (const statement of statements) {
    await pool.query(statement);
  }
  await updateExistingTables();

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
