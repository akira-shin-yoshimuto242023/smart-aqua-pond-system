const express = require("express");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const alertController = require("../controllers/alertController");

const router = express.Router();

router.get("/", asyncHandler(alertController.list));
router.post("/", requireAuth, asyncHandler(alertController.create));
router.patch("/:id/resolve", requireAuth, asyncHandler(alertController.resolve));

module.exports = router;
