const express = require("express");
const pool = require("../config/database");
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



router.post("/wifi-ingest", asyncHandler(async (req, res) => {
  const { 
    temperature, 
    water_level, 
    ph_level, 
    ammonia_level, 
    tds_ppm, 
    turbidity_voltage, 
    feed_weight, 
    status 
  } = req.body;

  if (temperature === undefined) {
    return res.status(400).json({ success: false, message: "Missing sensor data." });
  }

  // ⚠️ This is the critical fix. We are now saving all 8 columns.
  const [result] = await pool.execute(
    `INSERT INTO sensor_readings 
      (temperature, water_level, ph_level, ammonia_level, tds_ppm, turbidity_voltage, feed_weight, status) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      temperature, 
      water_level || 0, 
      ph_level || 0, 
      ammonia_level || 0, 
      tds_ppm || 0, 
      turbidity_voltage || 0, 
      feed_weight || 0, 
      status || 'NORMAL'
    ]
  );

  res.status(201).json({ success: true, id: result.insertId });
}));

module.exports = router;