const pool = require("../config/database");

// The stored sensor_readings columns define the widest value each sensor may
// produce, and the number of decimals the column can keep.
const SENSORS = [
  {
    key: "temperature",
    label: "Water temperature",
    unit: "°C",
    decimals: 1,
    min: -40,
    max: 999.9,
    hint: "Compare with a reference thermometer, or use an ice bath (0 °C) and boiling water (100 °C).",
  },
  {
    key: "ph_level",
    label: "pH",
    unit: "pH",
    decimals: 1,
    min: 0,
    max: 99.9,
    hint: "Use pH 4.00 and pH 7.00 buffer solutions as the two reference points.",
  },
  {
    key: "ammonia_level",
    label: "Ammonia",
    unit: "mg/L",
    decimals: 2,
    min: 0,
    max: 99.99,
    hint: "Match the probe against a known ammonia test result.",
  },
  {
    key: "feed_weight",
    label: "Feed hopper weight",
    unit: "kg",
    decimals: 2,
    min: 0,
    max: 999.99,
    hint: "Tare the empty hopper for one point, then hang a known mass for the second.",
  },
];

const MISSING_TABLE_MESSAGE =
  "Calibration table is missing. Run npm run migrate:schema in the backend folder.";

function sensorByKey(key) {
  return SENSORS.find((sensor) => sensor.key === key) || null;
}

function applyCalibration(raw, scale, offset, sensor) {
  if (!Number.isFinite(raw) || Math.abs(raw) > 1e9) {
    return { success: false, message: `The raw ${sensor.label.toLowerCase()} value is not a number.` };
  }

  const value = Number((raw * Number(scale) + Number(offset)).toFixed(sensor.decimals));
  if (!Number.isFinite(value) || value < sensor.min || value > sensor.max) {
    return {
      success: false,
      message: `The raw ${sensor.label.toLowerCase()} value calibrates to ${value}, outside ${sensor.min}–${sensor.max} ${sensor.unit}. Check the scale and offset.`,
    };
  }

  return { success: true, value };
}

async function loadStoredRows() {
  try {
    const [rows] = await pool.query(
      "SELECT sensor_key, scale, offset, updated_at FROM sensor_calibrations"
    );
    return { rows, setupRequired: false };
  } catch (error) {
    if (error.code === "ER_NO_SUCH_TABLE") return { rows: [], setupRequired: true };
    throw error;
  }
}

async function listCalibrations() {
  const { rows, setupRequired } = await loadStoredRows();
  const stored = new Map(rows.map((row) => [row.sensor_key, row]));

  return {
    setupRequired,
    sensors: SENSORS.map((sensor) => {
      const row = stored.get(sensor.key);
      return {
        ...sensor,
        scale: row ? Number(row.scale) : 1,
        offset: row ? Number(row.offset) : 0,
        updated_at: row?.updated_at || null,
      };
    }),
  };
}

async function saveCalibration(key, scale, offset) {
  const sensor = sensorByKey(key);

  await pool.execute(
    `INSERT INTO sensor_calibrations (sensor_key, scale, offset)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       scale = VALUES(scale),
       offset = VALUES(offset),
       updated_at = CURRENT_TIMESTAMP`,
    [sensor.key, scale, offset]
  );

  const [rows] = await pool.execute(
    "SELECT sensor_key, scale, offset, updated_at FROM sensor_calibrations WHERE sensor_key = ?",
    [sensor.key]
  );

  return {
    ...sensor,
    scale: Number(rows[0].scale),
    offset: Number(rows[0].offset),
    updated_at: rows[0].updated_at,
  };
}

// A board may only carry some probes, so a sensor that is absent from the
// payload is stored as NULL instead of a guessed value.
async function calibrateRawReading(rawValues) {
  const { sensors } = await listCalibrations();
  const readings = {};
  const errors = [];
  let provided = 0;

  for (const sensor of sensors) {
    const rawValue = rawValues?.[sensor.key];

    if (rawValue === undefined || rawValue === null || rawValue === "") {
      readings[sensor.key] = null;
      continue;
    }

    provided += 1;
    const result = applyCalibration(Number(rawValue), sensor.scale, sensor.offset, sensor);

    if (result.success) readings[sensor.key] = result.value;
    else errors.push(result.message);
  }

  if (!provided) {
    errors.push(`Send at least one of: ${SENSORS.map((sensor) => sensor.key).join(", ")}.`);
  }

  return errors.length ? { success: false, errors } : { success: true, readings };
}

module.exports = {
  MISSING_TABLE_MESSAGE,
  sensorByKey,
  listCalibrations,
  saveCalibration,
  calibrateRawReading,
};
