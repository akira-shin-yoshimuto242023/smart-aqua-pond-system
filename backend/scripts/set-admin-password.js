require("dotenv").config();
const bcrypt = require("bcryptjs");
const pool = require("../src/config/database");

async function main() {
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD;

  if (!password || password.length < 12) {
    throw new Error("Set ADMIN_PASSWORD in backend/.env to at least 12 characters.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await pool.execute(
    `INSERT INTO users (username, password_hash, role)
     VALUES (?, ?, 'admin')
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin'`,
    [username, passwordHash]
  );

  console.log(`Admin account '${username}' is ready. Password stored as a bcrypt hash.`);
}

main()
  .catch((error) => {
    console.error("Could not configure admin account:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
