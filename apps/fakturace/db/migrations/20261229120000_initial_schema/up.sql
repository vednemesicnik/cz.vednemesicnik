-- The images of signatures, each kept once under the sha256 of its bytes. A row is only ever
-- added: an issued invoice prints the image it was issued with, whatever its person signs with now.
CREATE TABLE signatures (
  key TEXT PRIMARY KEY NOT NULL,
  bytes BLOB NOT NULL,
  stored_at TEXT NOT NULL
) STRICT;

-- Everybody who signed in, under the name Google gave at the latest sign-in, with what a document
-- they issue takes from them. A row gives nobody a right: that is the group's.
CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  -- In lower case, and the only thing a sign-in is matched by.
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  issuer_label TEXT NOT NULL DEFAULT 'Vystavil' CHECK (issuer_label IN ('Vystavil', 'Vystavila')),
  signature_key TEXT REFERENCES signatures (key),
  signature_file_name TEXT,
  CHECK ((signature_key IS NULL) = (signature_file_name IS NULL))
) STRICT;

-- The association's data as the next document prints them. One row.
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  due_days INTEGER NOT NULL,
  email_template TEXT NOT NULL,
  footer TEXT NOT NULL,
  has_payment_qr INTEGER NOT NULL CHECK (has_payment_qr IN (0, 1)),
  reminder_template TEXT NOT NULL,
  -- Whose name and signature an invoice of a standing order carries.
  signing_person_id TEXT REFERENCES people (id) ON DELETE SET NULL,
  supplier_account_number TEXT NOT NULL,
  supplier_city TEXT NOT NULL,
  supplier_email TEXT NOT NULL,
  supplier_iban TEXT NOT NULL,
  supplier_ico TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  supplier_registration TEXT NOT NULL,
  supplier_street TEXT NOT NULL,
  supplier_web TEXT NOT NULL,
  supplier_zip TEXT NOT NULL,
  -- A JSON list of texts, in the order the form offers them.
  units TEXT NOT NULL,
  vat_note TEXT NOT NULL
) STRICT;

CREATE TABLE customers (
  id TEXT PRIMARY KEY NOT NULL,
  cc_email TEXT NOT NULL,
  city TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  -- The name and the day of whoever wrote the record, `NULL` where nobody is known.
  created_by TEXT,
  created_on TEXT,
  delivery TEXT NOT NULL CHECK (delivery IN ('email', 'in-person', 'post')),
  due_days INTEGER,
  email TEXT NOT NULL,
  founder TEXT NOT NULL,
  identification_number TEXT NOT NULL,
  is_archived INTEGER NOT NULL CHECK (is_archived IN (0, 1)),
  name TEXT NOT NULL,
  note TEXT NOT NULL,
  payment TEXT NOT NULL CHECK (payment IN ('bank', 'card', 'cash')),
  phone TEXT NOT NULL,
  rounding TEXT NOT NULL CHECK (rounding IN ('crowns', 'none', 'tenths')),
  street TEXT NOT NULL,
  tax_number TEXT NOT NULL,
  updated_by TEXT,
  updated_on TEXT,
  zip TEXT NOT NULL,
  CHECK ((created_by IS NULL) = (created_on IS NULL)),
  CHECK ((updated_by IS NULL) = (updated_on IS NULL))
) STRICT;

-- The rules of the standing orders. One is ended or paused, and deleted only while it has issued
-- nothing.
CREATE TABLE recurrence_plans (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  end_count INTEGER,
  end_kind TEXT NOT NULL CHECK (end_kind IN ('after-count', 'on-date', 'when-switched-off')),
  end_on TEXT,
  ended_at TEXT,
  ended_by TEXT,
  issued INTEGER NOT NULL,
  last_issued_on TEXT,
  name TEXT NOT NULL,
  order_number TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('draft', 'issued')),
  paused_at TEXT,
  paused_by TEXT,
  period TEXT NOT NULL CHECK (period IN ('half-yearly', 'monthly', 'quarterly', 'yearly')),
  starts_on TEXT NOT NULL,
  CHECK ((ended_at IS NULL) = (ended_by IS NULL)),
  CHECK ((paused_at IS NULL) = (paused_by IS NULL)),
  CHECK ((end_kind = 'after-count') = (end_count IS NOT NULL)),
  CHECK ((end_kind = 'on-date') = (end_on IS NOT NULL))
) STRICT;

CREATE INDEX recurrence_plans_by_customer ON recurrence_plans (customer_id);

-- The lines of the invoices a rule writes. No total: it is counted when an invoice is written.
CREATE TABLE recurrence_items (
  recurrence_id TEXT NOT NULL REFERENCES recurrence_plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (recurrence_id, position)
) STRICT;

-- The association as a document prints it, once for every different version, under the hash of its
-- content (`issuing-parties.server.ts`). A row never changes.
CREATE TABLE issuing_parties (
  hash TEXT PRIMARY KEY NOT NULL,
  footer TEXT NOT NULL,
  has_payment_qr INTEGER NOT NULL CHECK (has_payment_qr IN (0, 1)),
  signature_key TEXT REFERENCES signatures (key),
  signature_file_name TEXT,
  supplier_account_number TEXT NOT NULL,
  supplier_city TEXT NOT NULL,
  supplier_email TEXT NOT NULL,
  supplier_iban TEXT NOT NULL,
  supplier_ico TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  supplier_registration TEXT NOT NULL,
  supplier_street TEXT NOT NULL,
  supplier_web TEXT NOT NULL,
  supplier_zip TEXT NOT NULL,
  vat_note TEXT NOT NULL,
  CHECK ((signature_key IS NULL) = (signature_file_name IS NULL))
) STRICT;

-- Invoices and corrective documents, drafts included. The `customer_*` columns are the customer as
-- the document prints them, copied when it was written; money is in hellers.
CREATE TABLE invoices (
  id TEXT PRIMARY KEY NOT NULL,
  -- The press a corrective document was issued by, so that a second press finds it.
  act_key TEXT,
  cancelled_on TEXT,
  corrects_id TEXT REFERENCES invoices (id),
  corrects_number TEXT,
  customer_id TEXT REFERENCES customers (id),
  customer_city TEXT NOT NULL,
  customer_identification_number TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_street TEXT NOT NULL,
  customer_tax_number TEXT NOT NULL,
  customer_zip TEXT NOT NULL,
  delivery TEXT NOT NULL CHECK (delivery IN ('email', 'print')),
  delivery_email TEXT NOT NULL,
  due_date TEXT NOT NULL,
  internal_note TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  -- Derived, so the filter by year can never disagree with the date.
  issue_year INTEGER NOT NULL
    GENERATED ALWAYS AS (CAST(substr(issue_date, 1, 4) AS INTEGER)) VIRTUAL,
  issued_by TEXT NOT NULL,
  issuer_hash TEXT NOT NULL REFERENCES issuing_parties (hash),
  issuer_label TEXT NOT NULL CHECK (issuer_label IN ('Vystavil', 'Vystavila')),
  note TEXT NOT NULL,
  -- `NULL` in a draft. The one constraint that makes two documents of one number impossible.
  number TEXT UNIQUE,
  order_number TEXT NOT NULL,
  payment TEXT NOT NULL CHECK (payment IN ('bank', 'card', 'cash')),
  printed_on TEXT,
  recurrence_id TEXT REFERENCES recurrence_plans (id),
  refund_act_key TEXT,
  refunded_on TEXT,
  reminders INTEGER NOT NULL,
  replaces_number TEXT,
  returned_key TEXT,
  returned_on TEXT,
  returned_reason TEXT,
  rounding TEXT NOT NULL CHECK (rounding IN ('crowns', 'none', 'tenths')),
  sent_on TEXT,
  sent_via TEXT CHECK (sent_via IN ('email', 'in-person', 'post')),
  series TEXT NOT NULL CHECK (series IN ('correction', 'invoice')),
  status TEXT NOT NULL CHECK (status IN ('cancelled', 'draft', 'issued', 'sent')),
  total INTEGER NOT NULL,
  undelivered_at TEXT,
  undelivered_reason TEXT,
  write_off_key TEXT,
  write_off_on TEXT,
  write_off_reason TEXT,
  CHECK ((corrects_id IS NULL) = (corrects_number IS NULL)),
  CHECK ((returned_on IS NULL) = (returned_reason IS NULL)),
  CHECK ((undelivered_at IS NULL) = (undelivered_reason IS NULL)),
  CHECK ((write_off_on IS NULL) = (write_off_reason IS NULL))
) STRICT;

CREATE INDEX invoices_by_year ON invoices (issue_year);
CREATE INDEX invoices_by_customer ON invoices (customer_id);
CREATE INDEX invoices_by_corrected ON invoices (corrects_id);
CREATE INDEX invoices_by_recurrence ON invoices (recurrence_id);
CREATE INDEX invoices_by_act_key ON invoices (act_key);

-- The lines of an invoice. One has no ID: every save writes them anew, and nothing refers to a line.
CREATE TABLE invoice_items (
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL,
  total INTEGER NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (invoice_id, position)
) STRICT;

CREATE TABLE payments (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  -- The press that wrote it, so that a second press writes no second payment.
  act_key TEXT,
  amount INTEGER NOT NULL,
  is_confirmed INTEGER NOT NULL CHECK (is_confirmed IN (0, 1)),
  method TEXT NOT NULL CHECK (method IN ('bank', 'card', 'cash', 'offset')),
  paid_on TEXT NOT NULL,
  -- The order the payments were recorded in, which their days need not follow.
  position INTEGER NOT NULL,
  UNIQUE (invoice_id, position)
) STRICT;

CREATE INDEX payments_by_day ON payments (paid_on);

-- What happened to a document, in the order of writing. Rows are only ever added.
CREATE TABLE invoice_events (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  amount INTEGER,
  at TEXT NOT NULL,
  by TEXT NOT NULL,
  channel TEXT CHECK (channel IN ('email', 'in-person', 'post')),
  detail TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (
    kind IN (
      'cancelled', 'created', 'documentVersioned', 'edited', 'issued', 'paid', 'payment-edited',
      'payment-removed', 'refiled', 'refunded', 'reminded', 'restored', 'returned', 'sent',
      'unpaid', 'written-off'
    )
  ),
  -- The day it happened, where somebody wrote it down later.
  occurred_on TEXT,
  -- The version of the PDF it is about.
  version INTEGER
) STRICT;

CREATE INDEX invoice_events_by_invoice ON invoice_events (invoice_id);

-- The PDFs filed on Drive, with the whole invoice each was made from. Rows are only ever added.
CREATE TABLE document_versions (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER,
  -- The invoice as JSON (`invoice-snapshot.server.ts`).
  snapshot TEXT NOT NULL,
  version INTEGER NOT NULL,
  UNIQUE (invoice_id, version)
) STRICT;

-- The highest number each series has given out in a year. It only ever rises, so a number is never
-- given twice, not even one whose document is gone.
CREATE TABLE number_ledger (
  series TEXT NOT NULL CHECK (series IN ('correction', 'invoice')),
  year INTEGER NOT NULL,
  sequence INTEGER NOT NULL,
  PRIMARY KEY (series, year)
) STRICT;

-- The server side of the session cookie. `email` is `NULL` until somebody signs in.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_email ON sessions (email);
CREATE INDEX sessions_expires_at ON sessions (expires_at);

-- The runs of the background jobs and their starts by hand (the server kit's
-- `jobs/job-runs.server.ts`).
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
