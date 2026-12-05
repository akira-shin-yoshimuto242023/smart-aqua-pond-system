const express = require("express");
const crypto = require("crypto");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();
const DEVICE_CONTROLS = [
  { key: "inlet_pump", label: "Inlet pump" },
  { key: "outlet_pump", label: "Outlet pump" },
  { key: "fans", label: "Fans" },
  { key: "peristaltic_actuator", label: "Peristaltic actuator" },
];
const controlKeys = new Set(DEVICE_CONTROLS.map((control) => control.key));

function deviceKeyMatches(provided) {
  const expected = process.env.DEVICE_API_KEY || "";
  if (!expected || typeof provided !== "string") return false;
  const providedKey = Buffer.from(provided, "utf8");
  const configuredKey = Buffer.from(expected, "utf8");
  return providedKey.length === configuredKey.length && crypto.timingSafeEqual(providedKey, configuredKey);
}

router.get("/", requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.query("SELECT device_key, is_on, updated_at FROM device_controls");
  const stored = new Map(rows.map((row) => [row.device_key, row]));
  const controls = DEVICE_CONTROLS.map((control) => ({
    ...control,
    is_on: Boolean(stored.get(control.key)?.is_on),
    updated_at: stored.get(control.key)?.updated_at || null,
  }));

  res.json({ success: true, controls });
}));

// The Arduino/ESP32 polls this endpoint and applies the returned relay states.
router.get("/device", asyncHandler(async (req, res) => {
  if (!process.env.DEVICE_API_KEY) {
    return res.status(503).json({ success: false, message: "DEVICE_API_KEY is not configured." });
  }
  if (!deviceKeyMatches(req.headers["x-device-key"])) {
    return res.status(401).json({ success: false, message: "Invalid device key." });
  }

  const [rows] = await pool.query("SELECT device_key, is_on, updated_at FROM device_controls");
  const stored = new Map(rows.map((row) => [row.device_key, row]));
  res.json({
    success: true,
    controls: DEVICE_CONTROLS.map((control) => ({
      ...control,
      is_on: Boolean(stored.get(control.key)?.is_on),
      updated_at: stored.get(control.key)?.updated_at || null,
    })),
  });
}));

router.patch("/:device", requireAuth, asyncHandler(async (req, res) => {
  const device = req.params.device;
  const isOn = req.body?.is_on;
  if (!controlKeys.has(device)) {
    return res.status(400).json({ success: false, message: "Unknown device control." });
  }
  if (typeof isOn !== "boolean") {
    return res.status(400).json({ success: false, message: "Choose an on or off state." });
  }

  const control = DEVICE_CONTROLS.find((item) => item.key === device);
  await pool.execute(
    `INSERT INTO device_controls (device_key, label, is_on)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE is_on = VALUES(is_on), updated_at = CURRENT_TIMESTAMP`,
    [device, control.label, isOn]
  );

  const [rows] = await pool.execute(
    "SELECT device_key, is_on, updated_at FROM device_controls WHERE device_key = ?",
    [device]
  );
  res.json({
    success: true,
    message: `${control.label} turned ${isOn ? "on" : "off"}.`,
    control: { ...control, is_on: Boolean(rows[0].is_on), updated_at: rows[0].updated_at },
  });
}));

module.exports = router;
