-- data-table/transaction: none
--
-- Undoes `up.sql`. Whoever is known as a person comes back under the name they have now. The changes
-- of Settings, who set a standing order up and changed it, and the numbers of replaced invoices are
-- lost: the schema before has no place for them.

PRAGMA foreign_keys = OFF;

BEGIN;

-- customers
CREATE TABLE customers_old (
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

INSERT INTO customers_old (rowid, id, cc_email, city, contact_name, created_by, created_on, delivery, due_days, email, founder, identification_number, is_archived, name, note, payment, phone, rounding, street, tax_number, updated_by, updated_on, zip)
SELECT
  t.rowid,
  t.id,
  t.cc_email,
  t.city,
  t.contact_name,
  coalesce(t.created_by, (SELECT display_name FROM people WHERE id = t.created_by_person_id)),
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
  coalesce(t.updated_by, (SELECT display_name FROM people WHERE id = t.updated_by_person_id)),
  t.updated_on,
  t.zip
FROM customers AS t
ORDER BY t.rowid;
DROP TABLE customers;
ALTER TABLE customers_old RENAME TO customers;

-- recurrence_plans
CREATE TABLE recurrence_plans_old (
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
  starts_on TEXT NOT NULL, waiting_since TEXT,
  CHECK ((ended_at IS NULL) = (ended_by IS NULL)),
  CHECK ((paused_at IS NULL) = (paused_by IS NULL)),
  CHECK ((end_kind = 'after-count') = (end_count IS NOT NULL)),
  CHECK ((end_kind = 'on-date') = (end_on IS NOT NULL))
) STRICT;

INSERT INTO recurrence_plans_old (rowid, id, customer_id, end_count, end_kind, end_on, ended_at, ended_by, issued, last_issued_on, name, order_number, outcome, paused_at, paused_by, period, starts_on, waiting_since)
SELECT
  t.rowid,
  t.id,
  t.customer_id,
  t.end_count,
  t.end_kind,
  t.end_on,
  t.ended_at,
  coalesce(t.ended_by, (SELECT display_name FROM people WHERE id = t.ended_by_person_id)),
  t.issued,
  t.last_issued_on,
  t.name,
  t.order_number,
  t.outcome,
  t.paused_at,
  coalesce(t.paused_by, (SELECT display_name FROM people WHERE id = t.paused_by_person_id)),
  t.period,
  t.starts_on,
  t.waiting_since
FROM recurrence_plans AS t
ORDER BY t.rowid;
DROP TABLE recurrence_plans;
ALTER TABLE recurrence_plans_old RENAME TO recurrence_plans;
CREATE INDEX recurrence_plans_by_customer ON recurrence_plans (customer_id);

-- invoices
CREATE TABLE invoices_old (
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

INSERT INTO invoices_old (rowid, id, act_key, cancelled_on, corrects_id, corrects_number, customer_id, customer_city, customer_identification_number, customer_name, customer_street, customer_tax_number, customer_zip, delivery, delivery_email, due_date, internal_note, issue_date, issued_by, issuer_hash, issuer_label, note, number, order_number, payment, printed_on, recurrence_id, refund_act_key, refunded_on, reminders, returned_key, returned_on, returned_reason, rounding, sent_on, sent_via, series, status, total, undelivered_at, undelivered_reason, write_off_key, write_off_on, write_off_reason)
SELECT
  t.rowid,
  t.id,
  t.act_key,
  t.cancelled_on,
  t.corrects_id,
  t.corrects_number,
  t.customer_id,
  t.customer_city,
  t.customer_identification_number,
  t.customer_name,
  t.customer_street,
  t.customer_tax_number,
  t.customer_zip,
  t.delivery,
  t.delivery_email,
  t.due_date,
  t.internal_note,
  t.issue_date,
  t.issued_by,
  t.issuer_hash,
  t.issuer_label,
  t.note,
  t.number,
  t.order_number,
  t.payment,
  t.printed_on,
  t.recurrence_id,
  t.refund_act_key,
  t.refunded_on,
  t.reminders,
  t.returned_key,
  t.returned_on,
  t.returned_reason,
  t.rounding,
  t.sent_on,
  t.sent_via,
  t.series,
  t.status,
  t.total,
  t.undelivered_at,
  t.undelivered_reason,
  t.write_off_key,
  t.write_off_on,
  t.write_off_reason
FROM invoices AS t
ORDER BY t.rowid;
DROP TABLE invoices;
ALTER TABLE invoices_old RENAME TO invoices;
CREATE INDEX invoices_by_year ON invoices (issue_year);
CREATE INDEX invoices_by_customer ON invoices (customer_id);
CREATE INDEX invoices_by_corrected ON invoices (corrects_id);
CREATE INDEX invoices_by_recurrence ON invoices (recurrence_id);
CREATE INDEX invoices_by_act_key ON invoices (act_key);

-- invoice_events
CREATE TABLE invoice_events_old (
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
, signer_name TEXT, signer_standing TEXT
  CHECK (signer_standing IN ('outside', 'unverified'))
  CHECK ((signer_standing IS NULL) = (signer_name IS NULL))) STRICT;

INSERT INTO invoice_events_old (rowid, id, invoice_id, amount, at, by, channel, detail, kind, occurred_on, version, signer_name, signer_standing)
SELECT
  t.rowid,
  t.id,
  t.invoice_id,
  t.amount,
  t.at,
  coalesce(t.by, (SELECT display_name FROM people WHERE id = t.person_id)),
  t.channel,
  t.detail,
  t.kind,
  t.occurred_on,
  t.version,
  t.signer_name,
  t.signer_standing
FROM invoice_events AS t
ORDER BY t.rowid;
DROP TABLE invoice_events;
ALTER TABLE invoice_events_old RENAME TO invoice_events;
CREATE INDEX invoice_events_by_invoice ON invoice_events (invoice_id);

-- document_versions
CREATE TABLE document_versions_old (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_name TEXT,
  file_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER,
  -- The invoice as JSON (`invoice-snapshot.ts`).
  snapshot TEXT NOT NULL,
  version INTEGER NOT NULL,
  UNIQUE (invoice_id, version)
) STRICT;

INSERT INTO document_versions_old (rowid, id, invoice_id, created_at, created_by, file_id, file_name, file_url, sha256, size_bytes, snapshot, version)
SELECT
  t.rowid,
  t.id,
  t.invoice_id,
  t.created_at,
  coalesce(t.created_by, (SELECT display_name FROM people WHERE id = t.created_by_person_id)),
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
ALTER TABLE document_versions_old RENAME TO document_versions;

DROP TABLE settings_changes;

COMMIT;

PRAGMA foreign_keys = ON;
