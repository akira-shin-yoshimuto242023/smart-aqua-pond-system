const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.post("/login", asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ success: false, message: "Username and password are required." });
  }

  const [rows] = await pool.execute(
    "SELECT id, username, password_hash, role FROM users WHERE username = ? LIMIT 1",
    [String(username).trim()]
  );

  if (!rows.length || !(await bcrypt.compare(String(password), rows[0].password_hash))) {
    return res.status(401).json({ success: false, message: "Invalid username or password." });
  }

  const user = rows[0];
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "8h" }
  );

  res.json({
    success: true,
    token,
    user: { id: user.id, username: user.username, role: user.role }
  });
}));

router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT id, username, role FROM users WHERE id = ? LIMIT 1",
    [req.user.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: "User not found." });
  res.json({ success: true, user: rows[0] });
}));

module.exports = router;
