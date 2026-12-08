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

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000"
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
