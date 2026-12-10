const { z } = require("zod");

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: z.enum(["true", "false"]).default("false"),
  SCHEDULER_API_TOKEN: z.string().min(32, "SCHEDULER_API_TOKEN must be at least 32 characters"),
  NEXAM_BASE_URL: z.string().url(),
  NANALYTICS_BASE_URL: z.string().url(),
  NCOMMERCE_BASE_URL: z.string().url(),
  HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  HTTP_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  RETRY_BASE_DELAY_MS: z.coerce.number().int().positive().default(500),
  LOG_LEVEL: z.string().default("info")
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = {
  ...parsed.data,
  DATABASE_SSL: parsed.data.DATABASE_SSL === "true"
};
