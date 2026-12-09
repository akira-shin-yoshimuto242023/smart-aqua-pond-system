const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireDeviceKey } = require("../middleware/deviceAuth");
const asyncHandler = require("../utils/asyncHandler");
const sensorController = require("../controllers/sensorController");

const router = express.Router();

router.get("/latest", asyncHandler(sensorController.latest));
router.get("/readings", asyncHandler(sensorController.listReadings));
router.post("/demo-reading", requireAuth, asyncHandler(sensorController.createDemoReading));
router.post("/readings", requireDeviceKey, asyncHandler(sensorController.ingestReadings));

// Older sketches post to /wifi-ingest. It needs the same device key and stores
// values the same way, so both paths share one handler.
router.post("/wifi-ingest", requireDeviceKey, asyncHandler(sensorController.ingestReadings));

module.exports = router;
