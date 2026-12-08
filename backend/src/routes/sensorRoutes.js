const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireDeviceKey } = require("../middleware/deviceAuth");
const asyncHandler = require("../utils/asyncHandler");
const sensorController = require("../controllers/sensorController");

const router = express.Router();

router.get("/latest", asyncHandler(sensorController.latest));
router.get("/readings", asyncHandler(sensorController.listReadings));
router.post("/demo-reading", requireAuth, asyncHandler(sensorController.createDemoReading));
router.get("/calibrations", requireAuth, asyncHandler(sensorController.listCalibrations));
router.put("/calibrations/:sensor", requireAuth, asyncHandler(sensorController.saveCalibration));
router.post("/readings", requireDeviceKey, asyncHandler(sensorController.ingestReadings));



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
