const express = require("express");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const insightController = require("../controllers/insightController");

const router = express.Router();

router.get("/recommendations", requireAuth, asyncHandler(insightController.recommendations));
router.get("/disease-analysis", requireAuth, asyncHandler(insightController.diseaseAnalysis));
router.post("/disease-analysis", requireAuth, asyncHandler(insightController.analyzeSymptoms));

module.exports = router;
