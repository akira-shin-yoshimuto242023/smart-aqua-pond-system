// Wiring only: middleware and controller handlers, no business logic.
const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireDeviceKey } = require("../middleware/deviceAuth");
const asyncHandler = require("../utils/asyncHandler");
const controlController = require("../controllers/controlController");

const router = express.Router();

router.get("/", requireAuth, asyncHandler(controlController.list));
router.get("/device", requireDeviceKey, asyncHandler(controlController.list));
router.patch("/:device", requireAuth, asyncHandler(controlController.update));

module.exports = router;
