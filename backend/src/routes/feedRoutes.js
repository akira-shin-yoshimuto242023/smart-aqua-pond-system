const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const { consumeFeed } = require("../services/feedService");
const router = express.Router();

function parseGrams(value) {
  const grams = Number(value);
  return Number.isInteger(grams) && grams > 0 && grams <= 999990 && grams % 10 === 0
    ? grams
    : null;
}

router.get("/", asyncHandler(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM feed_inventory ORDER BY date DESC, id DESC");
  res.json({ success: true, inventory: rows });
}));

router.get("/schedule", requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM feed_schedule WHERE id = 1");
  res.json({ success: true, schedule: rows[0] || null });
}));

router.put("/schedule", requireAuth, asyncHandler(async (req, res) => {
  const feedTime = String(req.body?.feed_time || "");
  const grams = parseGrams(req.body?.amount_grams);
  const intervalHours = Number(req.body?.interval_hours);
  const enabled = req.body?.is_enabled ?? true;

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(feedTime)) {
    return res.status(400).json({ success: false, message: "Choose a valid feeding time." });
  }
  if (grams === null) {
    return res.status(400).json({ success: false, message: "Enter grams in multiples of 10 greater than zero." });
  }
  if (!Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 24) {
    return res.status(400).json({ success: false, message: "Choose a repeat interval from 1 to 24 hours." });
  }
  if (typeof enabled !== "boolean") {
    return res.status(400).json({ success: false, message: "Choose whether automatic feeding is enabled." });
  }

  await pool.execute(
    `INSERT INTO feed_schedule (id, feed_time, amount_grams, interval_hours, is_enabled)
     VALUES (1, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       feed_time = VALUES(feed_time),
       amount_grams = VALUES(amount_grams),
       interval_hours = VALUES(interval_hours),
       is_enabled = VALUES(is_enabled)`,
    [feedTime, grams, intervalHours, enabled]
  );

  const [rows] = await pool.query("SELECT * FROM feed_schedule WHERE id = 1");
  res.json({ success: true, message: "Automatic feeding schedule saved.", schedule: rows[0] });
}));

router.post("/release", requireAuth, asyncHandler(async (req, res) => {
  const grams = parseGrams(req.body?.amount_grams);
  if (grams === null) {
    return res.status(400).json({ success: false, message: "Enter grams in multiples of 10 greater than zero." });
  }

  const result = await consumeFeed(grams / 1000);
  if (!result.success) {
    return res.status(409).json({ success: false, message: "Insufficient recorded feed stock. Check the Arduino feeder weight or enter a smaller amount." });
  }

  res.status(201).json({ success: true, message: `Manual feed release recorded: ${grams} g.` });
}));

router.post("/add", requireAuth, asyncHandler(async (req, res) => {
  const amount = Number(req.body?.amount_kg);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999) {
    return res.status(400).json({ success: false, message: "Enter a valid feed amount greater than zero." });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT * FROM feed_inventory WHERE date = CURDATE() ORDER BY id DESC LIMIT 1 FOR UPDATE"
    );

    if (rows.length) {
      await connection.execute(
        "UPDATE feed_inventory SET feed_added_kg = feed_added_kg + ?, current_stock_kg = current_stock_kg + ? WHERE id = ?",
        [amount, amount, rows[0].id]
      );
    } else {
      await connection.execute(
        "INSERT INTO feed_inventory (date, feed_added_kg, feed_consumed_kg, current_stock_kg) VALUES (CURDATE(), ?, 0, ?)",
        [amount, amount]
      );
    }
    await connection.commit();
    res.status(201).json({ success: true, message: "Feed stock added." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.post("/consume", requireAuth, asyncHandler(async (req, res) => {
  const amount = Number(req.body?.amount_kg);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999) {
    return res.status(400).json({ success: false, message: "Enter a valid consumption amount greater than zero." });
  }

  const result = await consumeFeed(amount);
  if (!result.success) {
    return res.status(409).json({ success: false, message: "Insufficient recorded feed stock. Check the Arduino feeder weight or enter a smaller amount." });
  }

  res.json({ success: true, message: "Feed consumption recorded." });
}));

module.exports = router;
