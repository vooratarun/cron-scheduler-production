const pino = require("pino");
const config = require("./config");

module.exports = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: ["req.headers.authorization", "config.headers.Authorization"],
    censor: "[REDACTED]"
  },
  base: { service: "cron-scheduler" },
  timestamp: pino.stdTimeFunctions.isoTime
});
