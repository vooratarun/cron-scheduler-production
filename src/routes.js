const express = require("express");
const { randomUUID } = require("node:crypto");
const repository = require("./repository");
const { createJobSchema, validateSchedule } = require("./validation");
const { resolveJobType } = require("./job-types");

function createRouter(scheduler) {
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    try {
      res.json({ jobs: await repository.listJobs() });
    } catch (err) { next(err); }
  });

  router.post("/", async (req, res, next) => {
    try {
      const parsed = createJobSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      const input = parsed.data;
      validateSchedule(input.cronExpression, input.timezone);
      resolveJobType(input.jobType);
      const job = await repository.createJob({
        id: randomUUID(), ...input
      });
      scheduler.register(job);
      res.status(201).json({ job });
    } catch (err) { next(err); }
  });

  router.put("/:id", async (req, res, next) => {
    try {
      const parsed = createJobSchema.pick({
        cronExpression: true, timezone: true, payload: true
      }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
      const input = parsed.data;
      validateSchedule(input.cronExpression, input.timezone);
      const existing = await repository.getJob(req.params.id);
      if (!existing) return res.status(404).json({ error: "Job not found" });
      const job = await repository.updateJob(req.params.id, input);
      scheduler.register(job);
      res.json({ job });
    } catch (err) { next(err); }
  });

  router.post("/:id/pause", async (req, res, next) => {
    try {
      const job = await repository.setStatus(req.params.id, "PAUSED");
      if (!job) return res.status(404).json({ error: "Job not found" });
      scheduler.removeTask(job.id);
      res.json({ job });
    } catch (err) { next(err); }
  });

  router.post("/:id/resume", async (req, res, next) => {
    try {
      const job = await repository.setStatus(req.params.id, "ACTIVE");
      if (!job) return res.status(404).json({ error: "Job not found" });
      scheduler.register(job);
      res.json({ job });
    } catch (err) { next(err); }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      scheduler.removeTask(req.params.id);
      const deleted = await repository.deleteJob(req.params.id);
      if (!deleted) return res.status(404).json({ error: "Job not found" });
      res.status(204).send();
    } catch (err) { next(err); }
  });

  router.get("/:id/executions", async (req, res, next) => {
    try {
      const job = await repository.getJob(req.params.id);
      if (!job) return res.status(404).json({ error: "Job not found" });
      res.json({ executions: await repository.recentExecutions(req.params.id) });
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = createRouter;
