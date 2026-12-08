// Signed-in operator profile handler. Route wiring: ../routes/operatorRoutes.js.
const pool = require("../config/database");

async function me(req, res) {
  const [rows] = await pool.execute(
    "SELECT id, username, role FROM users WHERE id = ? LIMIT 1", [req.user.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: "Operator not found." });
  res.json({ success: true, operator: rows[0] });
}

module.exports = { me };
