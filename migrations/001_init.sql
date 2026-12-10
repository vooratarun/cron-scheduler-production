CREATE TABLE IF NOT EXISTS cron_jobs (
  id UUID PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  job_type VARCHAR(80) NOT NULL,
  cron_expression VARCHAR(100) NOT NULL,
  timezone VARCHAR(80) NOT NULL DEFAULT 'UTC',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'PAUSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cron_jobs_name ON cron_jobs(name);
CREATE INDEX IF NOT EXISTS idx_cron_jobs_status ON cron_jobs(status);

CREATE TABLE IF NOT EXISTS cron_job_executions (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES cron_jobs(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL
    CHECK (status IN ('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED')),
  attempt INTEGER NOT NULL DEFAULT 1,
  http_status INTEGER,
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_executions_job_created
  ON cron_job_executions(job_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_executions_status_created
  ON cron_job_executions(status, created_at DESC);
