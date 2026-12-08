// Relay control handlers. Route wiring: ../routes/controlRoutes.js.
const pool = require("../config/database");

const DEVICE_CONTROLS = [
  { key: "inlet_pump", label: "Inlet pump" },
  { key: "outlet_pump", label: "Outlet pump" },
  { key: "fans", label: "Fans" },
  { key: "peristaltic_actuator", label: "Peristaltic actuator" },
];
const controlKeys = new Set(DEVICE_CONTROLS.map((control) => control.key));

function withStoredState(rows) {
  const stored = new Map(rows.map((row) => [row.device_key, row]));
  return DEVICE_CONTROLS.map((control) => ({
    ...control,
    is_on: Boolean(stored.get(control.key)?.is_on),
    updated_at: stored.get(control.key)?.updated_at || null,
  }));
}

// One payload serves both callers: the dashboard (GET /) and the ESP32 (GET /device).
async function list(req, res) {
  const [rows] = await pool.query("SELECT device_key, is_on, updated_at FROM device_controls");
  res.json({ success: true, controls: withStoredState(rows) });
}

// Stores the requested relay state; the device applies it on its next poll.
async function update(req, res) {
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
}

module.exports = { list, update };
