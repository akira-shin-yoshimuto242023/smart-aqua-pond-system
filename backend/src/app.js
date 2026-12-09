const express = require("express");
const path = require("path");
const cors = require("cors");
const pool = require("./config/database");

const authRoutes = require("./routes/authRoutes");
const sensorRoutes = require("./routes/sensorRoutes");
const alertRoutes = require("./routes/alertRoutes");
const fishRoutes = require("./routes/fishRoutes");
const feedRoutes = require("./routes/feedRoutes");
const recordRoutes = require("./routes/recordRoutes");
const operatorRoutes = require("./routes/operatorRoutes");
const cameraRoutes = require("./routes/cameraRoutes");
const insightRoutes = require("./routes/insightRoutes");
const controlRoutes = require("./routes/controlRoutes");

const app = express();

// The dashboard is often opened from another device on the same network, so the
// browser sends an origin such as http://192.168.1.40:3000. FRONTEND_URL alone
// would reject it. Allow the configured origins and private LAN addresses.
const PRIVATE_HOST = /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

function isAllowedOrigin(origin) {
  if (!origin) return true; // curl, the ESP32, and same-origin requests
  const configured = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (configured.includes(origin)) return true;

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  return PRIVATE_HOST.test(parsed.hostname);
}

app.use(cors({
  origin(origin, callback) {
    callback(null, isAllowedOrigin(origin));
  },
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "Smart Aqua API is running.", timestamp: new Date().toISOString() });
});

app.get("/api/db-health", async (req, res, next) => {
  try {
    const [rows] = await pool.execute("SELECT DATABASE() AS database_name");
    res.json({ success: true, message: "MySQL connection successful.", database: rows[0].database_name });
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/sensors", sensorRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/fish", fishRoutes);
app.use("/api/feed", feedRoutes);
app.use("/api/records", recordRoutes);
app.use("/api/operators", operatorRoutes);
app.use("/api/camera", cameraRoutes);
app.use("/api/insights", insightRoutes);
app.use("/api/controls", controlRoutes);

// Frames saved by ai-worker, shown as evidence on the AI Analysis cards.
app.use("/ai-snapshots", express.static(path.join(__dirname, "..", "uploads", "ai-snapshots")));

app.use((req, res) => {
  res.status(404).json({ success: false, message: "API endpoint not found." });
});

app.use((error, req, res, next) => {
  console.error("API error:", error.message);
  res.status(500).json({ success: false, message: "An unexpected server error occurred." });
});


module.exports = app;
