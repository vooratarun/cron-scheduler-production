const { z } = require("zod");
const cron = require("node-cron");
const { JOB_TYPES } = require("./job-types");

const createJobSchema = z.object({
  name: z.string().trim().min(3).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
  jobType: z.enum(Object.keys(JOB_TYPES)),
  cronExpression: z.string().trim().min(9).max(100),
  timezone: z.string().trim().min(1).max(80).default("UTC"),
  payload: z.record(z.any()).default({})
}).strict();

function validateSchedule(expression, timezone) {
  if (!cron.validate(expression)) {
    const error = new Error("Invalid cron expression");
    error.statusCode = 400;
    throw error;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    const error = new Error(`Invalid timezone: ${timezone}`);
    error.statusCode = 400;
    throw error;
  }
}

module.exports = { createJobSchema, validateSchedule };
