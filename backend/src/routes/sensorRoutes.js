const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();

router.get("/latest", asyncHandler(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM sensor_readings ORDER BY timestamp DESC, id DESC LIMIT 1");
  res.json({ success: true, reading: rows[0] || null, simulated: false });
}));

router.get("/readings", asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 200);
  const [rows] = await pool.query(
    "SELECT * FROM sensor_readings ORDER BY timestamp DESC, id DESC LIMIT ?", [limit]
  );
  res.json({ success: true, readings: rows });
}));

// This endpoint creates clearly identified demo data; it does not read hardware.
router.post("/demo-reading", requireAuth, asyncHandler(async (req, res) => {
  const demo = {
    temperature: 29.1,
    ph_level: 7.8,
    ammonia_level: 0.60,
    feed_weight: 1.40,
    status: "REVIEW"
  };

  const [result] = await pool.execute(
    `INSERT INTO sensor_readings
      (temperature, ph_level, ammonia_level, feed_weight, status)
     VALUES (?, ?, ?, ?, ?)`,
    [demo.temperature, demo.ph_level, demo.ammonia_level, demo.feed_weight, demo.status]
  );

  const [rows] = await pool.execute("SELECT * FROM sensor_readings WHERE id = ?", [result.insertId]);
  res.status(201).json({ success: true, simulated: true, reading: rows[0] });
}));



// --- ESP32 INGESTION ENDPOINT ---
// Receives JSON from ESP32 and inserts into the database.
// The ESP32 will send voltages for pH and Ammonia, which we store temporarily in the ph_level/ammonia_level columns.
router.post("/ingest", asyncHandler(async (req, res) => {
  const { temperature, ph_voltage, ammonia_voltage, float_status } = req.body;

  if (temperature === undefined || ph_voltage === undefined || ammonia_voltage === undefined || !float_status) {
    return res.status(400).json({ success: false, message: "Missing sensor data fields." });
  }

  // Determine status based on simple rules (you can change these)
  let status = "NORMAL";
  if (float_status === "FULL") status = "REVIEW";
  if (temperature > 35 || temperature < 20) status = "ALERT";

  const [result] = await pool.execute(
    `INSERT INTO sensor_readings 
      (temperature, ph_level, ammonia_level, feed_weight, status) 
     VALUES (?, ?, ?, ?, ?)`,
    [temperature, ph_voltage, ammonia_voltage, 0.0, status]
  );

  res.status(201).json({ 
    success: true, 
    id: result.insertId, 
    message: "Sensor data ingested successfully." 
  });
}));

module.exports = router;
