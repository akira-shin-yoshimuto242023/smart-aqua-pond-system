const express = require("express");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const feedController = require("../controllers/feedController");

const router = express.Router();

router.get("/", asyncHandler(feedController.list));
router.get("/schedule", requireAuth, asyncHandler(feedController.getSchedule));
router.put("/schedule", requireAuth, asyncHandler(feedController.saveSchedule));
router.post("/release", requireAuth, asyncHandler(feedController.release));
router.post("/add", requireAuth, asyncHandler(feedController.add));
router.post("/consume", requireAuth, asyncHandler(feedController.consume));

module.exports = router;
