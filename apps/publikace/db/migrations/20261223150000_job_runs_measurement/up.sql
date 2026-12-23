-- What a run of a job in the app's own process cost everybody else in it, beside a quiet window
-- just before it, as JSON (`run-meter.server.ts` in the server kit). Empty for a run in Apps Script.
ALTER TABLE job_runs ADD COLUMN measurement TEXT;
