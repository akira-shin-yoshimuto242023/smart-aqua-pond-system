require("dotenv").config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "REPLACE_WITH_A_LONG_RANDOM_SECRET") {
  console.warn("WARNING: Set a unique JWT_SECRET in backend/.env before using authentication.");
}

const app = require("./app");
const pool = require("./config/database");
const { startFeedScheduler, stopFeedScheduler } = require("./services/feedScheduler");
const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(`Smart Aqua API running at http://localhost:${PORT}`);
  startFeedScheduler();
});

async function shutdown() {
  console.log("Shutting down Smart Aqua API...");
  stopFeedScheduler();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
