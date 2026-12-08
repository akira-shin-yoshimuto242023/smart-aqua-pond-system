const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const cameraController = require("../controllers/cameraController");

const router = express.Router();

router.get("/", asyncHandler(cameraController.get));

module.exports = router;
