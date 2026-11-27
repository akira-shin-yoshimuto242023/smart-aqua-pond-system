const pool = require("../config/database");

const CHECK_INTERVAL_MS = 30000;
let intervalId = null;
let running = false;

async function runDueScheduledFeed() {
  if (running) return;
  running = true;
  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [schedules] = await connection.execute(
      `SELECT * FROM feed_schedule
       WHERE id = 1
         AND is_enabled = TRUE
         AND interval_hours BETWEEN 1 AND 24
         AND MOD(
           MOD(TIMESTAMPDIFF(MINUTE, TIMESTAMP(CURDATE(), feed_time), NOW()), interval_hours * 60) + interval_hours * 60,
           interval_hours * 60
         ) = 0
         AND (last_run_at IS NULL OR last_run_at < NOW() - INTERVAL 1 MINUTE)
       FOR UPDATE`
    );

    if (!schedules.length) {
      await connection.rollback();
      return;
    }

    const grams = Number(schedules[0].amount_grams);
    if (!Number.isInteger(grams) || grams <= 0 || grams % 10 !== 0) {
      await connection.rollback();
      return;
    }

    const amountKg = grams / 1000;
    const [inventory] = await connection.execute(
      "SELECT * FROM feed_inventory ORDER BY date DESC, id DESC LIMIT 1 FOR UPDATE"
    );

    if (!inventory.length || Number(inventory[0].current_stock_kg) < amountKg) {
      await connection.rollback();
      console.warn("Scheduled feed skipped because stock is insufficient.");
      return;
    }

    await connection.execute(
      "UPDATE feed_inventory SET feed_consumed_kg = feed_consumed_kg + ?, current_stock_kg = current_stock_kg - ? WHERE id = ?",
      [amountKg, amountKg, inventory[0].id]
    );
    await connection.execute(
      "UPDATE feed_schedule SET last_run_date = CURDATE(), last_run_at = NOW() WHERE id = 1"
    );
    await connection.commit();
    console.log(`Automatic feed recorded: ${grams} g.`);
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    console.error("Automatic feed scheduler error:", error.message);
  } finally {
    connection?.release();
    running = false;
  }
}

function startFeedScheduler() {
  if (intervalId) return;
  runDueScheduledFeed();
  intervalId = setInterval(runDueScheduledFeed, CHECK_INTERVAL_MS);
  intervalId.unref?.();
}

function stopFeedScheduler() {
  if (!intervalId) return;
  clearInterval(intervalId);
  intervalId = null;
}

module.exports = { startFeedScheduler, stopFeedScheduler, runDueScheduledFeed };
