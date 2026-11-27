const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();
const allowedStatuses = ["Alive", "Dead", "Sold"];

router.get("/", asyncHandler(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM fish_inventory ORDER BY date_added DESC, id DESC");
  res.json({ success: true, fish: rows });
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
  const { species, estimated_weight_grams = null, status = "Alive", cause_of_death = null } = req.body || {};
  const speciesName = String(species || "").trim();
  if (!speciesName || speciesName.length > 50) {
    return res.status(400).json({ success: false, message: "A species name (maximum 50 characters) is required." });
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid fish status." });
  }
  const weight = estimated_weight_grams === "" || estimated_weight_grams == null ? null : Number(estimated_weight_grams);
  if (weight !== null && (!Number.isInteger(weight) || weight < 0)) {
    return res.status(400).json({ success: false, message: "Weight must be a non-negative whole number of grams." });
  }
  const cause = String(cause_of_death || "").trim().slice(0, 255);
  if (status === "Dead" && !cause) {
    return res.status(400).json({ success: false, message: "A cause of death is required for a dead fish." });
  }
  const [result] = await pool.execute(
    `INSERT INTO fish_inventory (species, estimated_weight_grams, status, cause_of_death, date_deceased)
     VALUES (?, ?, ?, ?, CASE WHEN ? = 'Dead' THEN NOW() ELSE NULL END)`,
    [speciesName, weight, status, status === "Dead" ? cause : null, status]
  );
  const [rows] = await pool.execute("SELECT * FROM fish_inventory WHERE id = ?", [result.insertId]);
  res.status(201).json({ success: true, fish: rows[0] });
}));

router.patch("/:id", requireAuth, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status, cause_of_death = null, estimated_weight_grams } = req.body || {};
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ success: false, message: "Invalid fish record ID." });
  if (!allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid fish status." });

  const weight = estimated_weight_grams === undefined || estimated_weight_grams === "" ? null : Number(estimated_weight_grams);
  if (weight !== null && (!Number.isInteger(weight) || weight < 0)) {
    return res.status(400).json({ success: false, message: "Weight must be a non-negative whole number." });
  }

  const [result] = await pool.execute(
    `UPDATE fish_inventory
     SET status = ?, cause_of_death = ?, estimated_weight_grams = ?,
         date_deceased = CASE WHEN ? = 'Dead' THEN COALESCE(date_deceased, NOW()) ELSE NULL END
     WHERE id = ?`,
    [status, cause_of_death ? String(cause_of_death).slice(0, 255) : null, weight, status, id]
  );
  if (!result.affectedRows) return res.status(404).json({ success: false, message: "Fish record not found." });
  res.json({ success: true, message: "Fish record updated." });
}));

router.delete("/:id", requireAuth, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ success: false, message: "Invalid fish record ID." });
  const [result] = await pool.execute("DELETE FROM fish_inventory WHERE id = ?", [id]);
  if (!result.affectedRows) return res.status(404).json({ success: false, message: "Fish record not found." });
  res.json({ success: true, message: "Fish record deleted." });
}));

module.exports = router;
