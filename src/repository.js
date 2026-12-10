const pool = require("./db");

async function listJobs() {
  const { rows } = await pool.query(
    "SELECT * FROM cron_jobs ORDER BY created_at ASC"
  );
  return rows;
}

async function getJob(id) {
  const { rows } = await pool.query("SELECT * FROM cron_jobs WHERE id = $1", [id]);
  return rows[0] || null;
}

async function createJob(job) {
  const { rows } = await pool.query(
    `INSERT INTO cron_jobs (id, name, job_type, cron_expression, timezone, payload, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE') RETURNING *`,
    [job.id, job.name, job.jobType, job.cronExpression, job.timezone, JSON.stringify(job.payload)]
  );
  return rows[0];
}

async function updateJob(id, job) {
  const { rows } = await pool.query(
    `UPDATE cron_jobs
       SET cron_expression = $2, timezone = $3, payload = $4, status = 'ACTIVE',
           updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id, job.cronExpression, job.timezone, JSON.stringify(job.payload)]
  );
  return rows[0] || null;
}

async function setStatus(id, status) {
  const { rows } = await pool.query(
    "UPDATE cron_jobs SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *",
    [id, status]
  );
  return rows[0] || null;
}

async function deleteJob(id) {
  const result = await pool.query("DELETE FROM cron_jobs WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function insertExecution({ jobId, scheduledFor, status = "RUNNING", attempt = 1 }) {
  const { rows } = await pool.query(
    `INSERT INTO cron_job_executions (job_id, scheduled_for, started_at, status, attempt)
     VALUES ($1, $2, NOW(), $3, $4) RETURNING id`,
    [jobId, scheduledFor, status, attempt]
  );
  return rows[0].id;
}

async function finishExecution(id, result) {
  await pool.query(
    `UPDATE cron_job_executions
       SET finished_at = NOW(), status = $2, http_status = $3,
           error_message = $4, duration_ms = $5
     WHERE id = $1`,
    [id, result.status, result.httpStatus ?? null, result.errorMessage ?? null, result.durationMs]
  );
}

async function recentExecutions(jobId, limit = 50) {
  const { rows } = await pool.query(
    `SELECT * FROM cron_job_executions
      WHERE job_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [jobId, limit]
  );
  return rows;
}

module.exports = {
  listJobs, getJob, createJob, updateJob, setStatus, deleteJob,
  insertExecution, finishExecution, recentExecutions
};
