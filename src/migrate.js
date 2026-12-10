require("dotenv").config();
const fs = require("node:fs/promises");
const path = require("node:path");
const pool = require("./db");

(async () => {
  try {
    const sql = await fs.readFile(path.join(__dirname, "..", "migrations", "001_init.sql"), "utf8");
    await pool.query(sql);
    console.log("Database migration completed");
  } catch (err) {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
