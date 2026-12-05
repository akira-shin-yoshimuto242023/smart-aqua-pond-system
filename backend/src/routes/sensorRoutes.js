const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireDeviceKey } = require("../middleware/deviceAuth");
const asyncHandler = require("../utils/asyncHandler");
const sensorController = require("../controllers/sensorController");

const router = express.Router();

router.get("/latest", asyncHandler(sensorController.latest));
router.get("/readings", asyncHandler(sensorController.listReadings));
router.post("/demo-reading", requireAuth, asyncHandler(sensorController.createDemoReading));
router.get("/calibrations", requireAuth, asyncHandler(sensorController.listCalibrations));
router.put("/calibrations/:sensor", requireAuth, asyncHandler(sensorController.saveCalibration));
router.post("/readings", requireDeviceKey, asyncHandler(sensorController.ingestReadings));

module.exports = router;
