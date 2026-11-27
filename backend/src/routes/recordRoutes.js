const express = require("express");
const pool = require("../config/database");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();

router.get("/", asyncHandler(async (req, res) => {
  const [readings] = await pool.query("SELECT id, timestamp, temperature, ph_level, ammonia_level, feed_weight, status FROM sensor_readings ORDER BY timestamp DESC LIMIT 50");
  const [alerts] = await pool.query("SELECT id, timestamp, alert_type, species, probable_cause, is_resolved FROM ai_alerts ORDER BY timestamp DESC LIMIT 50");
  const [feed] = await pool.query("SELECT id, date, feed_added_kg, feed_consumed_kg, current_stock_kg FROM feed_inventory ORDER BY date DESC LIMIT 50");
  const [fish] = await pool.query("SELECT id, species, status, date_added, date_deceased, cause_of_death, estimated_weight_grams FROM fish_inventory ORDER BY date_added DESC LIMIT 50");
  res.json({ success: true, records: { readings, alerts, feed, fish } });
}));

module.exports = router;
