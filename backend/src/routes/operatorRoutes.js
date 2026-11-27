const express = require("express");
const { requireAuth } = require("../middleware/auth");
const pool = require("../config/database");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();

router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT id, username, role FROM users WHERE id = ? LIMIT 1", [req.user.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: "Operator not found." });
  res.json({ success: true, operator: rows[0] });
}));

module.exports = router;
