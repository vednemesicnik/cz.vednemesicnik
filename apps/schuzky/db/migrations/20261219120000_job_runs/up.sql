-- The runs of the background jobs (`16d`, #1301). A run is open from its start until it says how
-- it ended; `interval_minutes` is how often the job runs, `error_text` what a failed run left for
-- the administrators.
--
-- Times are UTC instants as ISO 8601 text with milliseconds, as everywhere in the schema.
CREATE TABLE job_runs (
  id TEXT PRIMARY KEY NOT NULL,
  job TEXT NOT NULL CHECK (job <> ''),
  run_key TEXT NOT NULL UNIQUE,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  interval_minutes INTEGER NOT NULL CHECK (interval_minutes > 0),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('ok', 'failed')),
  error_text TEXT,
  summary TEXT,
  CHECK ((finished_at IS NULL) = (outcome IS NULL))
) STRICT;

CREATE INDEX job_runs_by_job ON job_runs (job, started_at);

-- Who started a job by hand. `run_key` is the run it opened; a run no row names is the
-- schedule's.
CREATE TABLE job_starts (
  id TEXT PRIMARY KEY NOT NULL,
  job TEXT NOT NULL CHECK (job <> ''),
  start_key TEXT NOT NULL UNIQUE,
  requested_by_email TEXT NOT NULL,
  requested_by_name TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  failed_at TEXT,
  run_key TEXT UNIQUE
) STRICT;

CREATE INDEX job_starts_by_job ON job_starts (job, requested_at);
