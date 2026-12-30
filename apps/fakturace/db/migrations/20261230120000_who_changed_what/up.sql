-- data-table/transaction: none
--
-- Who did something is a person, by their row, and a name alone only where there is no person: the
-- scheduler, the spreadsheet the first invoices came from, and what is older than this migration,
-- whose names are left as they are. Every change of Settings is recorded, and an invoice no longer
-- keeps the number of the one it replaces, which nothing read.

PRAGMA foreign_keys = OFF;

BEGIN;

-- customers
CREATE TABLE customers_new (
  id TEXT PRIMARY KEY NOT NULL,
  cc_email TEXT NOT NULL,
  city TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  -- The day the record was written and by whom, `NULL` where nobody is known: a person by their
  -- row, or a name alone where the record is older than the link to a person.
  created_by TEXT,
  created_by_person_id TEXT REFERENCES people (id),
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
  updated_by_person_id TEXT REFERENCES people (id),
  updated_on TEXT,
  zip TEXT NOT NULL,
  CHECK ((created_on IS NOT NULL) = (created_by IS NOT NULL) + (created_by_person_id IS NOT NULL)),
  CHECK ((updated_on IS NOT NULL) = (updated_by IS NOT NULL) + (updated_by_person_id IS NOT NULL))
) STRICT;

INSERT INTO customers_new (rowid, id, cc_email, city, contact_name, created_by, created_on, delivery, due_days, email, founder, identification_number, is_archived, name, note, payment, phone, rounding, street, tax_number, updated_by, updated_on, zip)
SELECT
  t.rowid,
  t.id,
  t.cc_email,
  t.city,
  t.contact_name,
  t.created_by,
  t.created_on,
  t.delivery,
  t.due_days,
  t.email,
  t.founder,
  t.identification_number,
  t.is_archived,
  t.name,
  t.note,
  t.payment,
  t.phone,
  t.rounding,
  t.street,
  t.tax_number,
  t.updated_by,
  t.updated_on,
  t.zip
FROM customers AS t
ORDER BY t.rowid;
DROP TABLE customers;
ALTER TABLE customers_new RENAME TO customers;

-- recurrence_plans
CREATE TABLE recurrence_plans_new (
  id TEXT PRIMARY KEY NOT NULL,
  -- Who set the rule up and who last changed it, `NULL` where the rule is older than the record.
  created_at TEXT,
  created_by_person_id TEXT REFERENCES people (id),
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  end_count INTEGER,
  end_kind TEXT NOT NULL CHECK (end_kind IN ('after-count', 'on-date', 'when-switched-off')),
  end_on TEXT,
  ended_at TEXT,
  -- A person by their row, or a name alone where the act is older than the link to a person.
  ended_by TEXT,
  ended_by_person_id TEXT REFERENCES people (id),
  issued INTEGER NOT NULL,
  last_issued_on TEXT,
  name TEXT NOT NULL,
  order_number TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('draft', 'issued')),
  paused_at TEXT,
  paused_by TEXT,
  paused_by_person_id TEXT REFERENCES people (id),
  period TEXT NOT NULL CHECK (period IN ('half-yearly', 'monthly', 'quarterly', 'yearly')),
  starts_on TEXT NOT NULL,
  updated_at TEXT,
  updated_by_person_id TEXT REFERENCES people (id),
  -- When a due invoice of the rule first waited for the check of the signer's membership; `NULL`
  -- while nothing waits.
  waiting_since TEXT,
  CHECK ((created_at IS NULL) = (created_by_person_id IS NULL)),
  CHECK ((updated_at IS NULL) = (updated_by_person_id IS NULL)),
  CHECK ((ended_at IS NOT NULL) = (ended_by IS NOT NULL) + (ended_by_person_id IS NOT NULL)),
  CHECK ((paused_at IS NOT NULL) = (paused_by IS NOT NULL) + (paused_by_person_id IS NOT NULL)),
  CHECK ((end_kind = 'after-count') = (end_count IS NOT NULL)),
  CHECK ((end_kind = 'on-date') = (end_on IS NOT NULL))
) STRICT;

INSERT INTO recurrence_plans_new (rowid, id, customer_id, end_count, end_kind, end_on, ended_at, ended_by, issued, last_issued_on, name, order_number, outcome, paused_at, paused_by, period, starts_on, waiting_since)
SELECT
  t.rowid,
  t.id,
  t.customer_id,
  t.end_count,
  t.end_kind,
  t.end_on,
  t.ended_at,
  t.ended_by,
  t.issued,
  t.last_issued_on,
  t.name,
  t.order_number,
  t.outcome,
  t.paused_at,
  t.paused_by,
  t.period,
  t.starts_on,
  t.waiting_since
FROM recurrence_plans AS t
ORDER BY t.rowid;
DROP TABLE recurrence_plans;
ALTER TABLE recurrence_plans_new RENAME TO recurrence_plans;
CREATE INDEX recurrence_plans_by_customer ON recurrence_plans (customer_id);

-- invoice_events
CREATE TABLE invoice_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  amount INTEGER,
  at TEXT NOT NULL,
  -- Whoever did it, a person by their row. A name alone is the scheduler, the spreadsheet the
  -- invoices came from, or an event older than the link to a person.
  by TEXT,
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
  person_id TEXT REFERENCES people (id),
  -- Whom the scheduler could not issue a draft under and why: `outside` for an account in no access
  -- group, `unverified` for one whose membership could not be checked: for a whole day, unless
  -- `detail` names a reason of its own, which left the draft at once. Kept as a name, since the draft
  -- tells of that day, whoever signs for the association later.
  signer_name TEXT,
  signer_standing TEXT CHECK (signer_standing IN ('outside', 'unverified')),
  -- The version of the PDF it is about.
  version INTEGER,
  CHECK ((by IS NULL) <> (person_id IS NULL)),
  CHECK ((signer_standing IS NULL) = (signer_name IS NULL))
) STRICT;

INSERT INTO invoice_events_new (rowid, id, invoice_id, amount, at, by, channel, detail, kind, occurred_on, signer_name, signer_standing, version)
SELECT
  t.rowid,
  t.id,
  t.invoice_id,
  t.amount,
  t.at,
  t.by,
  t.channel,
  t.detail,
  t.kind,
  t.occurred_on,
  t.signer_name,
  t.signer_standing,
  t.version
FROM invoice_events AS t
ORDER BY t.rowid;
DROP TABLE invoice_events;
ALTER TABLE invoice_events_new RENAME TO invoice_events;
CREATE INDEX invoice_events_by_invoice ON invoice_events (invoice_id);

-- document_versions
CREATE TABLE document_versions_new (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  -- As in `invoice_events`: a person by their row, or a name alone.
  created_by TEXT,
  created_by_person_id TEXT REFERENCES people (id),
  file_id TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER,
  -- The invoice as JSON (`invoice-snapshot.ts`).
  snapshot TEXT NOT NULL,
  version INTEGER NOT NULL,
  CHECK ((created_by IS NULL) <> (created_by_person_id IS NULL)),
  UNIQUE (invoice_id, version)
) STRICT;

INSERT INTO document_versions_new (rowid, id, invoice_id, created_at, created_by, file_id, file_name, file_url, sha256, size_bytes, snapshot, version)
SELECT
  t.rowid,
  t.id,
  t.invoice_id,
  t.created_at,
  t.created_by,
  t.file_id,
  t.file_name,
  t.file_url,
  t.sha256,
  t.size_bytes,
  t.snapshot,
  t.version
FROM document_versions AS t
ORDER BY t.rowid;
DROP TABLE document_versions;
ALTER TABLE document_versions_new RENAME TO document_versions;

-- invoices
ALTER TABLE invoices DROP COLUMN replaces_number;

-- Every changed field of Settings, for good (the server kit's
-- `settings-changes/settings-changes.server.ts`). `NULL` in a value is nothing in the field.
CREATE TABLE settings_changes (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people (id),
  field TEXT NOT NULL CHECK (field <> ''),
  old_value TEXT,
  new_value TEXT,
  CHECK (old_value IS NOT new_value)
) STRICT;

COMMIT;

PRAGMA foreign_keys = ON;
