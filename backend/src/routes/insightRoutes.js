const express = require("express");
const pool = require("../config/database");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const {
  SYMPTOMS,
  getFishRecommendations,
  analyzeFishHealth,
} = require("../services/insightService");

const router = express.Router();
const allowedSymptoms = new Set(SYMPTOMS.map(([id]) => id));

async function getLatestReading() {
  const [rows] = await pool.query(
    "SELECT * FROM sensor_readings ORDER BY timestamp DESC, id DESC LIMIT 1",
  );
  return rows[0] || null;
}

router.get("/recommendations", requireAuth, asyncHandler(async (req, res) => {
  const reading = await getLatestReading();
  res.json({ success: true, guidance: getFishRecommendations(reading) });
}));

router.get("/disease-analysis", requireAuth, asyncHandler(async (req, res) => {
  const reading = await getLatestReading();
  res.json({ success: true, analysis: analyzeFishHealth({ reading }) });
}));

router.post("/disease-analysis", requireAuth, asyncHandler(async (req, res) => {
  const { species = "", symptoms = [] } = req.body || {};

  if (typeof species !== "string" || species.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Species must be text with a maximum of 80 characters.",
    });
  }

  if (!Array.isArray(symptoms) || symptoms.length > SYMPTOMS.length) {
    return res.status(400).json({
      success: false,
      message: "Select a valid list of fish symptoms.",
    });
  }

  if (symptoms.some((symptom) => typeof symptom !== "string" || !allowedSymptoms.has(symptom))) {
    return res.status(400).json({
      success: false,
      message: "One or more selected symptoms are not supported.",
    });
  }

  const reading = await getLatestReading();
  res.json({
    success: true,
    analysis: analyzeFishHealth({ reading, symptoms, species }),
  });
}));

module.exports = router;
