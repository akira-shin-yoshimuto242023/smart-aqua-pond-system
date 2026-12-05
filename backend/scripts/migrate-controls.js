require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../src/config/database");

const controls = [
  ["inlet_pump", "Inlet pump"],
  ["outlet_pump", "Outlet pump"],
  ["fans", "Fans"],
  ["peristaltic_actuator", "Peristaltic actuator"],
];

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, "../database/device-controls.sql"), "utf8");
  await pool.query(sql);

  for (const [deviceKey, label] of controls) {
    await pool.execute(
      "INSERT IGNORE INTO device_controls (device_key, label, is_on) VALUES (?, ?, FALSE)",
      [deviceKey, label]
    );
  }

  console.log("Device controls table ready.");
}

migrate()
  .catch((error) => {
    console.error("Could not prepare device controls:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
