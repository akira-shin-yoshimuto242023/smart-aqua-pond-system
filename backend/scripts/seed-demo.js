require("dotenv").config();
const pool = require("../src/config/database");

const readings = [
  ["2026-11-26 08:00:00", 28.6, 7.2, 0.08, 1.25, "NORMAL"],
  ["2026-11-26 09:00:00", 28.8, 7.1, 0.1, 1.3, "NORMAL"],
  ["2026-11-26 10:00:00", 29.1, 7.0, 0.12, 1.2, "NORMAL"],
  ["2026-11-26 11:00:00", 29.4, 6.9, 0.16, 1.15, "NORMAL"],
  ["2026-11-26 12:00:00", 29.6, 6.8, 0.2, 1.1, "NORMAL"],
  ["2026-11-26 13:00:00", 29.8, 6.7, 0.24, 1.05, "NORMAL"],
  ["2026-11-26 14:00:00", 30.1, 6.6, 0.28, 0.95, "WARNING"],
  ["2026-11-26 15:00:00", 30.3, 6.5, 0.32, 0.9, "WARNING"],
  ["2026-11-26 16:00:00", 30.5, 6.4, 0.38, 0.85, "WARNING"],
  ["2026-11-26 17:00:00", 30.2, 6.6, 0.3, 0.9, "WARNING"],
  ["2026-11-26 18:00:00", 29.9, 6.8, 0.22, 1.0, "NORMAL"],
  ["2026-11-26 19:00:00", 30.4, 6.6, 0.32, 0.95, "WARNING"],
];

const alerts = [
  ["2026-11-26 18:40:00", "Ammonia increase", "Tilapia", null, "Water test showed ammonia above the preferred range.", false],
  ["2026-11-26 17:20:00", "Reduced feeding response", "Milkfish", null, "Feeding response was lower than the recent pattern.", false],
  ["2026-11-26 16:05:00", "Surface gathering", "Catfish", null, "Observation marked resolved after water checks.", true],
];

const fish = [
  ["Tilapia", "Alive", "2026-11-20 08:00:00", null, null, 420],
  ["Milkfish", "Alive", "2026-11-18 09:30:00", null, null, 680],
  ["Catfish", "Alive", "2026-11-15 10:15:00", null, null, 950],
  ["Tilapia", "Dead", "2026-11-12 08:00:00", "2026-11-24 14:00:00", "Recorded illness", 310],
  ["Common carp", "Sold", "2026-11-10 11:00:00", null, null, 500],
];

const feed = [
  ["2026-11-24", 25, 3.5, 21.5],
  ["2026-11-25", 20, 4.2, 37.3],
  ["2026-11-26", 15, 5.1, 47.2],
];

async function seed() {
  const connection = await pool.getConnection();
  const counts = { readings: 0, alerts: 0, fish: 0, feed: 0 };

  try {
    await connection.beginTransaction();

    for (const row of readings) {
      const [result] = await connection.execute(
        `INSERT INTO sensor_readings (\`timestamp\`, temperature, ph_level, ammonia_level, feed_weight, status)
         SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM sensor_readings WHERE \`timestamp\` = ?
         )`,
        [...row, row[0]],
      );
      counts.readings += result.affectedRows;
    }

    for (const row of alerts) {
      const [result] = await connection.execute(
        `INSERT INTO ai_alerts (\`timestamp\`, alert_type, species, image_path, probable_cause, is_resolved)
         SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM ai_alerts
           WHERE \`timestamp\` = ? AND alert_type = ? AND species = ?
         )`,
        [...row, row[0], row[1], row[2]],
      );
      counts.alerts += result.affectedRows;
    }

    for (const row of fish) {
      const [result] = await connection.execute(
        `INSERT INTO fish_inventory (species, status, date_added, date_deceased, cause_of_death, estimated_weight_grams)
         SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM fish_inventory WHERE species = ? AND date_added = ?
         )`,
        [...row, row[0], row[2]],
      );
      counts.fish += result.affectedRows;
    }

    for (const row of feed) {
      const [result] = await connection.execute(
        `INSERT INTO feed_inventory (\`date\`, feed_added_kg, feed_consumed_kg, current_stock_kg)
         SELECT ?, ?, ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM feed_inventory WHERE \`date\` = ?
         )`,
        [...row, row[0]],
      );
      counts.feed += result.affectedRows;
    }

    await connection.commit();
    console.log("Sample data ready:", counts);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

seed()
  .catch((error) => {
    console.error("Could not add sample data:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
