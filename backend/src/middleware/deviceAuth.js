const crypto = require("crypto");

function deviceKeyMatches(provided) {
  const expected = process.env.DEVICE_API_KEY || "";
  if (!expected || typeof provided !== "string") return false;
  const providedKey = Buffer.from(provided, "utf8");
  const configuredKey = Buffer.from(expected, "utf8");
  return providedKey.length === configuredKey.length && crypto.timingSafeEqual(providedKey, configuredKey);
}

function requireDeviceKey(req, res, next) {
  if (!process.env.DEVICE_API_KEY) {
    return res.status(503).json({ success: false, message: "DEVICE_API_KEY is not configured." });
  }
  if (!deviceKeyMatches(req.headers["x-device-key"])) {
    return res.status(401).json({ success: false, message: "Invalid device key." });
  }
  next();
}

module.exports = { requireDeviceKey };
