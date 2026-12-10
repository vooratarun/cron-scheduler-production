# Production-oriented Node.js Cron Scheduler

A single-instance scheduler service that persists job definitions in PostgreSQL and invokes a fixed allowlist of internal microservice APIs. Jobs can be created, updated, paused, resumed and deleted at runtime without restarting the process.

## Architecture

Admin/CMS -> Scheduler REST API -> PostgreSQL job registry -> node-cron -> allowlisted internal API -> nExam / nAnalytics / nCommerce.

This implementation intentionally does **not** accept arbitrary URLs from API callers. The caller selects a `jobType`; the scheduler resolves it to a configured internal service and fixed path in `src/job-types.js`.

## Requirements

- Node.js 20+
- PostgreSQL 14+
- Internal network access to the downstream services

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `SCHEDULER_API_TOKEN` (at least 32 characters), and internal service base URLs.
3. Install dependencies: `npm install`.
4. Run migration: `npm run migrate`.
5. Start: `npm start`.

Or use Docker Compose after creating `.env`:
- `docker compose up -d --build`
- Run migration inside the container: `docker compose exec scheduler npm run migrate`

## API authentication

All `/api/jobs` endpoints require:

`Authorization: Bearer <SCHEDULER_API_TOKEN>`

Keep this API private behind an internal load balancer/VPN. Use TLS if traffic crosses an untrusted network. Rotate the token using your secrets manager.

## API

### Register a job (takes effect immediately)

`POST /api/jobs`

```json
{
  "name": "daily-student-report",
  "jobType": "GENERATE_DAILY_STUDENT_REPORT",
  "cronExpression": "0 1 * * *",
  "timezone": "Asia/Kolkata",
  "payload": { "reportDate": "yesterday" }
}
```

Supported job types are defined in `src/job-types.js`. Update those fixed mappings to match your actual internal API routes.

### List jobs

`GET /api/jobs`

### Update a job (reschedules immediately)

`PUT /api/jobs/{id}`

```json
{
  "cronExpression": "0 2 * * *",
  "timezone": "Asia/Kolkata",
  "payload": { "reportDate": "yesterday" }
}
```

### Pause / resume

- `POST /api/jobs/{id}/pause`
- `POST /api/jobs/{id}/resume`

### Delete

`DELETE /api/jobs/{id}`

### Execution history

`GET /api/jobs/{id}/executions`

### Health

- `GET /health/live`
- `GET /health/ready`

## Example curl

```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Authorization: Bearer $SCHEDULER_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name":"hourly-exam-analytics",
    "jobType":"PROCESS_EXAM_ANALYTICS",
    "cronExpression":"0 * * * *",
    "timezone":"Asia/Kolkata",
    "payload":{"lookbackHours":1}
  }'
```

## Operational behavior

- Job definitions survive restarts because they are stored in PostgreSQL.
- On startup, all ACTIVE jobs are loaded and registered.
- New/updated jobs are registered in memory immediately after the DB write.
- A job does not overlap with itself within this process. A tick during an active execution is recorded as `SKIPPED`.
- Downstream calls have a timeout and retry transient network errors, HTTP 408, 429 and 5xx responses with exponential backoff.
- Execution history records success/failure/skip and duration.
- Graceful shutdown stops new schedules and waits for in-flight calls to finish (bounded by downstream HTTP timeout plus retry delays).

## Production checklist

1. Run exactly one scheduler replica. Do not autoscale this service horizontally.
2. Put it on a private subnet and expose management APIs only to trusted admin services.
3. Use a secrets manager for DB credentials and API token.
4. Configure PostgreSQL backups, monitoring and connection limits.
5. Add service-to-service authentication (mTLS or signed service JWT) to downstream APIs. The example currently sends correlation headers; it does not implement downstream authentication.
6. Ensure downstream endpoints are idempotent. A timeout can occur after a service completed its work but before the scheduler received the response; retries can therefore repeat a request.
7. Alert on repeated failures and monitor execution duration and skipped jobs.
8. Add retention/partitioning for `cron_job_executions` as volume grows.
9. Add rate limits and audit logging to management endpoints before exposing them to a CMS.
10. Verify cron expressions and timezone behavior against your required schedule before production rollout.

## Important limitations to address before high-criticality use

- This is a single-process scheduler. It has in-memory overlap protection, not cross-process coordination. Keep one replica.
- A process crash during a job can leave a `RUNNING` execution row. Add a startup reconciliation policy (for example, mark stale RUNNING rows as FAILED) before relying on execution history for automated recovery.
- The example does not implement missed-run catch-up. If the service is down at a scheduled time, that occurrence is missed.
- Retries are safe only when downstream operations are idempotent. For critical jobs, pass a stable business idempotency key and implement deduplication in the target service.
- Configure the fixed job type paths in `src/job-types.js` to your actual API endpoints.
