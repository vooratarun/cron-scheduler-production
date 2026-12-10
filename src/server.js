require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const pinoHttp = require("pino-http");
const config = require("./config");
const logger = require("./logger");
const pool = require("./db");
const authenticate = require("./auth");
const Scheduler = require("./scheduler");
const createRouter = require("./routes");

const app = express();
const scheduler = new Scheduler();

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "256kb" }));
app.use(pinoHttp({ logger }));

app.get("/health/live", (req, res) => res.json({ status: "ok" }));
app.get("/health/ready", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "not_ready" });
  }
});

app.use("/api/jobs", authenticate, createRouter(scheduler));

app.use((err, req, res, next) => {
  logger.error({ err }, "Request failed");
  res.status(err.statusCode || 500).json({
    error: err.statusCode ? err.message : "Internal server error"
  });
});

let server;

async function shutdown(signal) {
  logger.info({ signal }, "Shutting down");
  server?.close();
  await scheduler.stop();
  await pool.end();
  process.exit(0);
}

async function main() {
  await pool.query("SELECT 1");
  await scheduler.start();
  server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, "Cron scheduler listening");
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

main().catch((err) => {
  logger.fatal({ err }, "Startup failed");
  process.exit(1);
});
