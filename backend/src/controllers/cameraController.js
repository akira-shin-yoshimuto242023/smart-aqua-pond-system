// Camera mode handler. Route wiring: ../routes/cameraRoutes.js.
// "usb" uses the browser webcam; "stream" shows CAMERA_STREAM_URL (MJPEG).
function get(req, res) {
  const streamUrl = process.env.CAMERA_STREAM_URL || "";
  res.json({
    success: true,
    camera: { mode: streamUrl ? "stream" : "usb", streamUrl: streamUrl || null }
  });
}

module.exports = { get };
