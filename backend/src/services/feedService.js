const pool = require("../config/database");

async function consumeFeed(amountKg) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT * FROM feed_inventory ORDER BY date DESC, id DESC LIMIT 1 FOR UPDATE"
    );

    if (!rows.length || Number(rows[0].current_stock_kg) < amountKg) {
      await connection.rollback();
      return { success: false };
    }

    await connection.execute(
      "UPDATE feed_inventory SET feed_consumed_kg = feed_consumed_kg + ?, current_stock_kg = current_stock_kg - ? WHERE id = ?",
      [amountKg, amountKg, rows[0].id]
    );
    await connection.commit();
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { consumeFeed };
