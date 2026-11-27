require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../src/config/database");

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, "../database/feed-schedule.sql"), "utf8");
  await pool.execute(sql);

  const [columns] = await pool.query("SHOW COLUMNS FROM feed_schedule");
  const names = new Set(columns.map((column) => column.Field));

  if (!names.has("interval_hours")) {
    await pool.execute("ALTER TABLE feed_schedule ADD COLUMN interval_hours INT NOT NULL DEFAULT 24 AFTER amount_grams");
  }
  if (!names.has("last_run_at")) {
    await pool.execute("ALTER TABLE feed_schedule ADD COLUMN last_run_at DATETIME NULL AFTER last_run_date");
  }

  console.log("Feeding schedule table ready.");
}

migrate()
  .catch((error) => {
    console.error("Could not prepare feeding schedule:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
