const cron = require("node-cron");
const { randomUUID } = require("node:crypto");
const repository = require("./repository");
const { resolveJobType } = require("./job-types");
const { invokeService } = require("./http-client");
const logger = require("./logger");

class Scheduler {
  constructor() {
    this.tasks = new Map();
    this.running = new Set();
    this.stopping = false;
  }

  async start() {
    const jobs = await repository.listJobs();
    for (const job of jobs) {
      if (job.status === "ACTIVE") this.register(job);
    }
    logger.info({ activeJobs: this.tasks.size }, "Scheduler initialized");
  }

  register(job) {
    this.removeTask(job.id);
    if (job.status !== "ACTIVE" || this.stopping) return;

    const task = cron.schedule(job.cron_expression, () => {
      void this.execute(job);
    }, { timezone: job.timezone, name: job.id });

    this.tasks.set(job.id, task);
    logger.info({ jobId: job.id, expression: job.cron_expression, timezone: job.timezone }, "Job scheduled");
  }

  removeTask(id) {
    const existing = this.tasks.get(id);
    if (existing) {
      existing.stop();
      this.tasks.delete(id);
    }
  }

  async execute(job) {
    if (this.stopping) return;

    // In-memory overlap protection is sufficient for the single scheduler process.
    if (this.running.has(job.id)) {
      logger.warn({ jobId: job.id }, "Skipping overlapping execution");
      try {
        const executionId = await repository.insertExecution({
          jobId: job.id, scheduledFor: new Date(), status: "SKIPPED"
        });
        await repository.finishExecution(executionId, {
          status: "SKIPPED", durationMs: 0, errorMessage: "Previous execution still running"
        });
      } catch (err) {
        logger.error({ err, jobId: job.id }, "Could not record skipped execution");
      }
      return;
    }

    this.running.add(job.id);
    const started = Date.now();
    const executionId = randomUUID();

    let dbExecutionId;
    try {
      dbExecutionId = await repository.insertExecution({
        jobId: job.id, scheduledFor: new Date(), status: "RUNNING"
      });
      const definition = resolveJobType(job.job_type);
      const result = await invokeService(definition, job.payload, {
        executionId, jobId: job.id
      });
      await repository.finishExecution(dbExecutionId, {
        status: "SUCCEEDED",
        httpStatus: result.httpStatus,
        durationMs: Date.now() - started
      });
      logger.info({ jobId: job.id, durationMs: Date.now() - started }, "Job succeeded");
    } catch (err) {
      logger.error({ err, jobId: job.id }, "Job failed");
      if (dbExecutionId) {
        try {
          await repository.finishExecution(dbExecutionId, {
            status: "FAILED",
            errorMessage: String(err.message).slice(0, 2000),
            httpStatus: err.response?.status,
            durationMs: Date.now() - started
          });
        } catch (dbErr) {
          logger.error({ err: dbErr, jobId: job.id }, "Could not persist failed execution");
        }
      }
    } finally {
      this.running.delete(job.id);
    }
  }

  async stop() {
    this.stopping = true;
    for (const id of this.tasks.keys()) this.removeTask(id);
    // In-flight calls are bounded by HTTP_TIMEOUT_MS; wait for them to settle.
    while (this.running.size > 0) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

module.exports = Scheduler;
