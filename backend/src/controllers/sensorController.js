// Sensor readings, device ingest and demo handlers.
// Route wiring: ../routes/sensorRoutes.js.
const pool = require("../config/database");

// The stored sensor_readings columns define the widest value each sensor may
// produce, and the number of decimals the column can keep.
const SENSORS = [
  { key: "temperature", label: "Water temperature", unit: "°C", decimals: 1, min: -40, max: 999.9 },
  { key: "ph_level", label: "pH", unit: "pH", decimals: 1, min: 0, max: 99.9 },
  { key: "ammonia_level", label: "Ammonia", unit: "mg/L", decimals: 2, min: 0, max: 99.99 },
  { key: "feed_weight", label: "Feed hopper weight", unit: "kg", decimals: 2, min: 0, max: 999.99 },
  { key: "water_level", label: "Water level", unit: "cm", decimals: 0, min: 0, max: 400 },
  { key: "tds_ppm", label: "TDS", unit: "ppm", decimals: 2, min: 0, max: 99999.99 },
  { key: "turbidity_voltage", label: "Turbidity", unit: "V", decimals: 2, min: 0, max: 5 },
];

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

// The Arduino/ESP32 posts values in engineering units here and they are stored
// as sent. A board may only carry some probes, so an absent sensor is stored as
// NULL. A value outside its column range is also stored as NULL and reported as
// a warning, so one bad probe does not discard the other readings.
function readPostedValues(body) {
  const readings = {};
  const warnings = [];
  let provided = 0;
  let valid = 0;

  for (const sensor of SENSORS) {
    const rawValue = body?.[sensor.key];

    if (rawValue === undefined || rawValue === null || rawValue === "") {
      readings[sensor.key] = null;
      continue;
    }

    provided += 1;
    const value = Number(rawValue);

    if (!Number.isFinite(value) || Math.abs(value) > 1e9) {
      readings[sensor.key] = null;
      warnings.push(`The ${sensor.label.toLowerCase()} value is not a number and was not stored.`);
    } else if (value < sensor.min || value > sensor.max) {
      readings[sensor.key] = null;
      warnings.push(
        `The ${sensor.label.toLowerCase()} value ${value} is outside ${sensor.min}–${sensor.max} ${sensor.unit} and was not stored.`
      );
    } else {
      readings[sensor.key] = Number(value.toFixed(sensor.decimals));
      valid += 1;
    }
  }

  if (!provided) {
    return {
      success: false,
      errors: [`Send at least one of: ${SENSORS.map((sensor) => sensor.key).join(", ")}.`],
    };
  }
  if (!valid) {
    return { success: false, errors: warnings };
  }

  return { success: true, readings, warnings };
}

async function ingestReadings(req, res) {
  const result = readPostedValues(req.body || {});
  if (!result.success) {
    return res.status(400).json({ success: false, message: "The reading could not be stored.", errors: result.errors });
  }

  const status = typeof req.body?.status === "string" && req.body.status.trim()
    ? req.body.status.trim().toUpperCase().slice(0, 20)
    : "NORMAL";
  const values = result.readings;

  const [insert] = await pool.execute(
    `INSERT INTO sensor_readings
      (temperature, ph_level, ammonia_level, feed_weight, water_level, tds_ppm, turbidity_voltage, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      values.temperature,
      values.ph_level,
      values.ammonia_level,
      values.feed_weight,
      values.water_level,
      values.tds_ppm,
      values.turbidity_voltage,
      status,
    ]
  );

  const [rows] = await pool.execute("SELECT * FROM sensor_readings WHERE id = ?", [insert.insertId]);
  res.status(201).json({
    success: true,
    simulated: false,
    reading: rows[0],
    warnings: result.warnings,
  });
}

module.exports = {
  latest,
  listReadings,
  createDemoReading,
  ingestReadings,
};
