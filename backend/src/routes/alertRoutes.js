const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      "SELECT * FROM ai_alerts ORDER BY timestamp DESC, id DESC LIMIT 100",
    );
    res.json({ success: true, alerts: rows });
  }),
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      alert_type,
      species,
      image_path = null,
      probable_cause = null,
    } = req.body || {};
    if (!alert_type || !species) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Alert type and species are required.",
        });
    }
    const [result] = await pool.execute(
      "INSERT INTO ai_alerts (alert_type, species, image_path, probable_cause) VALUES (?, ?, ?, ?)",
      [
        String(alert_type).slice(0, 50),
        String(species).slice(0, 50),
        image_path ? String(image_path).slice(0, 255) : null,
        probable_cause ? String(probable_cause).slice(0, 255) : null,
      ],
    );
    const [rows] = await pool.execute("SELECT * FROM ai_alerts WHERE id = ?", [
      result.insertId,
    ]);
    res.status(201).json({ success: true, simulated: true, alert: rows[0] });
  }),
);

router.patch(
  "/:id/resolve",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1)
      return res
        .status(400)
        .json({ success: false, message: "Invalid alert ID." });
    const [result] = await pool.execute(
      "UPDATE ai_alerts SET is_resolved = TRUE WHERE id = ?",
      [id],
    );
    if (!result.affectedRows)
      return res
        .status(404)
        .json({ success: false, message: "Alert not found." });
    res.json({ success: true, message: "Alert marked as resolved." });
  }),
);

module.exports = router;
