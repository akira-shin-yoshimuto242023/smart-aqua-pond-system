const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const recordController = require("../controllers/recordController");

const router = express.Router();

router.get("/", asyncHandler(recordController.list));

module.exports = router;
