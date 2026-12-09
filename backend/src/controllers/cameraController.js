// Camera source handler. Route wiring: ../routes/cameraRoutes.js.
// "stream" shows the pond camera that the AI worker serves as MJPEG.
// "usb" uses the webcam of the browser that shows the page.
const STREAM_PORT = process.env.STREAM_PORT || 8090;
const PROBE_TIMEOUT_MS = 1500;

// The address that the browser used to reach this API also reaches the worker,
// so "auto" works on this computer and on a phone in the same network.
function requestHostname(req) {
  const host = (req.headers.host || "").split(":")[0];
  if (!host || host === "localhost") return "127.0.0.1";
  return host;
}

// CAMERA_STREAM_URL may be empty or "auto" to use the worker on this computer.
function resolveStreamUrl(req) {
  const configured = (process.env.CAMERA_STREAM_URL || "").trim();
  if (!configured || configured === "auto") {
    return `http://${requestHostname(req)}:${STREAM_PORT}/stream`;
  }
  return configured;
}

// A short request tells if the worker answers. The MJPEG body is not read.
async function isReachable(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { method: "GET", signal: controller.signal, cache: "no-store" });
    if (response.body) response.body.cancel().catch(() => {});
    return response.ok;
  } catch (error) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function get(req, res) {
  const streamUrl = resolveStreamUrl(req);
  const reachable = await isReachable(streamUrl);
  res.json({
    success: true,
    camera: {
      mode: reachable ? "stream" : "usb",
      streamUrl,
      reachable
    }
  });
}

module.exports = { get };
