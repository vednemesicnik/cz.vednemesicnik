-- When the mail service took the e-mail that tells the applicant how a request ended (#1212). A
-- decided request without it offers _Poslat znovu_; the history shows it as the e-mail sent.
-- Times are UTC instants as ISO 8601 text with milliseconds, as in the first migration.
ALTER TABLE requests ADD COLUMN decision_mailed_at TEXT;
