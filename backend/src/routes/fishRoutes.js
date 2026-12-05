const express = require("express");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const fishController = require("../controllers/fishController");

const router = express.Router();

router.get("/", asyncHandler(fishController.list));
router.post("/", requireAuth, asyncHandler(fishController.create));
router.patch("/:id", requireAuth, asyncHandler(fishController.update));
router.delete("/:id", requireAuth, asyncHandler(fishController.remove));

module.exports = router;
