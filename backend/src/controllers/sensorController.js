// Sensor readings, device ingest and calibration handlers.
// Route wiring: ../routes/sensorRoutes.js.
const pool = require("../config/database");
const calibration = require("../services/calibrationService");

async function latest(req, res) {
  const [rows] = await pool.query("SELECT * FROM sensor_readings ORDER BY timestamp DESC, id DESC LIMIT 1");
  res.json({ success: true, reading: rows[0] || null, simulated: false });
}

async function listReadings(req, res) {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 200);
  const [rows] = await pool.query(
    "SELECT * FROM sensor_readings ORDER BY timestamp DESC, id DESC LIMIT ?", [limit]
  );
  res.json({ success: true, readings: rows });
}

// Creates clearly identified demo data; it does not read hardware.
async function createDemoReading(req, res) {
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
}

// Calibration is stored in the database and applied here, so a probe can be
// recalibrated from the dashboard without reflashing the device.
async function listCalibrations(req, res) {
  const { sensors, setupRequired } = await calibration.listCalibrations();
  res.json({ success: true, setupRequired, sensors });
}

async function saveCalibration(req, res) {
  const sensor = calibration.sensorByKey(req.params.sensor);
  if (!sensor) {
    return res.status(400).json({ success: false, message: "Unknown sensor." });
  }

  const scale = Number(req.body?.scale);
  const offset = Number(req.body?.offset);

  if (!Number.isFinite(scale) || scale <= 0 || scale > 1000000) {
    return res.status(400).json({ success: false, message: "Scale must be a positive number." });
  }
  if (!Number.isFinite(offset) || Math.abs(offset) > 1000000) {
    return res.status(400).json({ success: false, message: "Offset must be a number between -1000000 and 1000000." });
  }

  try {
    const saved = await calibration.saveCalibration(sensor.key, scale, offset);
    res.json({ success: true, message: `${sensor.label} calibration saved.`, sensor: saved });
  } catch (error) {
    if (error.code === "ER_NO_SUCH_TABLE") {
      return res.status(503).json({ success: false, message: calibration.MISSING_TABLE_MESSAGE });
    }
    throw error;
  }
}

// The Arduino/ESP32 posts raw probe values here; the stored calibration is
// applied before the reading is written. Probes the board does not have are
// omitted and stored as NULL.
async function ingestReadings(req, res) {
  const result = await calibration.calibrateRawReading(req.body || {});
  if (!result.success) {
    return res.status(400).json({ success: false, message: "The reading could not be stored.", errors: result.errors });
  }

  const status = typeof req.body?.status === "string" && req.body.status.trim()
    ? req.body.status.trim().toUpperCase().slice(0, 20)
    : "NORMAL";
  const values = result.readings;

  const [insert] = await pool.execute(
    `INSERT INTO sensor_readings
      (temperature, ph_level, ammonia_level, feed_weight, status)
     VALUES (?, ?, ?, ?, ?)`,
    [values.temperature, values.ph_level, values.ammonia_level, values.feed_weight, status]
  );

  const [rows] = await pool.execute("SELECT * FROM sensor_readings WHERE id = ?", [insert.insertId]);
  res.status(201).json({ success: true, simulated: false, reading: rows[0] });
}

module.exports = {
  latest,
  listReadings,
  createDemoReading,
  listCalibrations,
  saveCalibration,
  ingestReadings,
};
