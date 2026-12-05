const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();
const allowedStatuses = ["Alive", "Dead", "Sold"];

router.get("/", asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT f.id, f.species,
            COALESCE(NULLIF(f.category, ''), f.species) AS category,
            f.status, f.date_added, f.date_deceased,
            CASE WHEN f.status = 'Dead' THEN (
              SELECT a.probable_cause
              FROM ai_alerts a
              WHERE a.species = f.species
                AND a.probable_cause IS NOT NULL
                AND a.probable_cause <> ''
              ORDER BY a.timestamp DESC, a.id DESC
              LIMIT 1
            ) ELSE NULL END AS cause_of_death,
            f.estimated_weight_grams
     FROM fish_inventory f
     ORDER BY COALESCE(NULLIF(f.category, ''), f.species) ASC, f.date_added DESC, f.id DESC`
  );
  res.json({ success: true, fish: rows });
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
  const { species, estimated_weight_grams = null, status = "Alive" } = req.body || {};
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
  const [result] = await pool.execute(
    `INSERT INTO fish_inventory (species, category, estimated_weight_grams, status, cause_of_death, date_deceased)
     VALUES (?, ?, ?, ?,
       CASE WHEN ? = 'Dead' THEN (
         SELECT probable_cause FROM ai_alerts
         WHERE species = ? AND probable_cause IS NOT NULL AND probable_cause <> ''
         ORDER BY timestamp DESC, id DESC LIMIT 1
       ) ELSE NULL END,
       CASE WHEN ? = 'Dead' THEN NOW() ELSE NULL END)`,
    [speciesName, speciesName, weight, status, status, speciesName, status]
  );
  const [rows] = await pool.execute("SELECT * FROM fish_inventory WHERE id = ?", [result.insertId]);
  res.status(201).json({ success: true, fish: rows[0] });
}));

router.patch("/:id", requireAuth, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status, estimated_weight_grams } = req.body || {};
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ success: false, message: "Invalid fish record ID." });
  if (!allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid fish status." });

  const weight = estimated_weight_grams === undefined || estimated_weight_grams === "" ? null : Number(estimated_weight_grams);
  if (weight !== null && (!Number.isInteger(weight) || weight < 0)) {
    return res.status(400).json({ success: false, message: "Weight must be a non-negative whole number." });
  }

  const [result] = await pool.execute(
    `UPDATE fish_inventory
     SET status = ?, estimated_weight_grams = ?,
         cause_of_death = CASE WHEN ? = 'Dead' THEN (
           SELECT probable_cause FROM ai_alerts
           WHERE species = fish_inventory.species
             AND probable_cause IS NOT NULL AND probable_cause <> ''
           ORDER BY timestamp DESC, id DESC LIMIT 1
         ) ELSE NULL END,
         date_deceased = CASE WHEN ? = 'Dead' THEN COALESCE(date_deceased, NOW()) ELSE NULL END
     WHERE id = ?`,
    [status, weight, status, status, id]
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
