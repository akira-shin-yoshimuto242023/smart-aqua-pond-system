const express = require("express");
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const operatorController = require("../controllers/operatorController");

const router = express.Router();

router.get("/me", requireAuth, asyncHandler(operatorController.me));

module.exports = router;
