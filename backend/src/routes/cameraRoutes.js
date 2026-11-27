const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();

// mode "usb" uses a webcam attached to the computer running the browser.
// mode "stream" shows an MJPEG stream from a camera device (CAMERA_STREAM_URL).
router.get("/", asyncHandler(async (req, res) => {
  const streamUrl = process.env.CAMERA_STREAM_URL || "";
  res.json({
    success: true,
    camera: { mode: streamUrl ? "stream" : "usb", streamUrl: streamUrl || null }
  });
}));

module.exports = router;
