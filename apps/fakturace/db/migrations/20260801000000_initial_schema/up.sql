/*
 * The schema as it stood when the journal was introduced.
 *
 * ## Why this one migration is written with IF NOT EXISTS
 *
 * Every other migration will run exactly once, because the journal says whether it has
 * run — so every other migration should use plain `CREATE TABLE` and let a second run
 * fail loudly. This one cannot. It has to be able to land on `db/fakturace.sqlite`, which
 * was written before any journal existed and already holds all of these tables, and on a
 * file aged back to an older shape by the migration tests. On the first it is a complete
 * no-op; on the second it fills in what is missing, which is exactly what the code this
 * file replaces did on every open.
 *
 * Do not copy the idiom into the next migration.
 */

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  due_days INTEGER NOT NULL,
  email_template TEXT NOT NULL,
  footer TEXT NOT NULL,
  reminder_template TEXT NOT NULL,
  signature_data_url TEXT,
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
  vat_note TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  archived INTEGER NOT NULL,
  cc_email TEXT NOT NULL,
  city TEXT NOT NULL,
  contact_name TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'cz',
  created_by TEXT NOT NULL DEFAULT '',
  created_on TEXT NOT NULL DEFAULT '',
  delivery TEXT NOT NULL DEFAULT 'email',
  due_days INTEGER,
  email TEXT NOT NULL,
  founder TEXT NOT NULL,
  ico TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL,
  payment TEXT NOT NULL DEFAULT 'bank',
  rounding TEXT NOT NULL DEFAULT 'none',
  phone TEXT NOT NULL,
  street TEXT NOT NULL,
  tax_number TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_on TEXT NOT NULL DEFAULT '',
  zip TEXT NOT NULL
) STRICT;

/*
 * The frozen issuing party, content-addressed by the sha256 of its own fields.
 *
 * Not columns on the invoice, for one blunt reason: the signature is a data URI of
 * up to 500 kB, and copying it onto every invoice would put the database into the
 * hundreds of megabytes within a few hundred documents — which would break the
 * nightly Drive snapshot, whose whole design assumes single-digit megabytes travelling
 * as a POST body. The party changes maybe once a year, so hashing collapses hundreds
 * of identical copies into one row.
 *
 * Addressing it by content rather than by an id also makes the freeze checkable: a
 * row cannot be edited for one invoice without changing its hash and thereby becoming
 * a different row, so "frozen" is a property of the schema rather than a promise the
 * writing code makes. Rows are only ever inserted, never updated or deleted.
 */
CREATE TABLE IF NOT EXISTS issuing_parties (
  hash TEXT PRIMARY KEY,
  footer TEXT NOT NULL,
  signature_data_url TEXT,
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
  vat_note TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  cancelled_on TEXT,
  corrects_id TEXT,
  corrects_number TEXT,
  customer_city TEXT NOT NULL,
  customer_ico TEXT NOT NULL,
  customer_id TEXT REFERENCES customers(id),
  customer_name TEXT NOT NULL,
  customer_street TEXT NOT NULL,
  customer_tax_number TEXT NOT NULL,
  customer_zip TEXT NOT NULL,
  delivery_email TEXT NOT NULL,
  due_date TEXT NOT NULL,
  internal_note TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  /*
   * The plan this came out of. Deliberately not a foreign key: a plan is only ever
   * deletable while it has issued nothing, so nothing can dangle, and leaving the
   * constraint off keeps this column identical to the one the migration adds.
   */
  recurrence_id TEXT,
  issued_by TEXT NOT NULL,
  issuer_hash TEXT NOT NULL REFERENCES issuing_parties(hash),
  note TEXT NOT NULL,
  /* The one constraint that makes a duplicate document number impossible. */
  number TEXT UNIQUE,
  order_number TEXT NOT NULL DEFAULT '',
  reminders INTEGER NOT NULL,
  replaces_number TEXT,
  returned_on TEXT,
  returned_reason TEXT,
  sent_on TEXT,
  sent_via TEXT,
  series TEXT NOT NULL,
  rounding TEXT NOT NULL DEFAULT 'none',
  status TEXT NOT NULL,
  total INTEGER NOT NULL,
  write_off_on TEXT,
  write_off_reason TEXT,
  /*
   * Derived rather than stored, so the year filter can never disagree with the date
   * it filters on. A stored copy would need something to keep it in step on every
   * edit, and that something is exactly what eventually forgets.
   */
  issue_year INTEGER GENERATED ALWAYS AS (CAST(substr(issue_date, 1, 4) AS INTEGER)) VIRTUAL
) STRICT;

CREATE INDEX IF NOT EXISTS invoices_by_year ON invoices (issue_year);
CREATE INDEX IF NOT EXISTS invoices_by_customer ON invoices (customer_id);

CREATE TABLE IF NOT EXISTS invoice_items (
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL,
  total INTEGER NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (invoice_id, position)
) STRICT;

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  confirmed INTEGER NOT NULL,
  method TEXT NOT NULL,
  note TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  /* Arrival order. Ids sort lexically, so p10 would land before p9. */
  seq INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS payments_by_invoice ON payments (invoice_id, seq);

/*
 * Append-only in fact, not just by convention: writes only ever insert rows past the
 * highest sequence already there, and nothing in this file deletes or updates one.
 */
CREATE TABLE IF NOT EXISTS invoice_events (
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  at TEXT NOT NULL,
  by TEXT NOT NULL,
  detail TEXT NOT NULL,
  kind TEXT NOT NULL,
  /* Which PDF version the entry is about; null when it is about none. */
  version INTEGER,
  PRIMARY KEY (invoice_id, seq)
) STRICT;

/*
 * One row per PDF ever filed. Append-only, like the events above: the design's 5c
 * promises older versions stay downloadable, so nothing here updates or deletes a row.
 *
 * UNIQUE (invoice_id, version) is the point of keeping this in SQLite rather than
 * deriving it — two renders racing for version 2 is refused by the database instead of
 * being merely defended against in application code.
 *
 * snapshot is the complete invoice as JSON. Text rather than a pile of columns because
 * nothing queries into it: it is read whole, to diff against or to re-render from.
 */
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  template TEXT NOT NULL,
  version INTEGER NOT NULL,
  UNIQUE (invoice_id, version)
) STRICT;

CREATE INDEX IF NOT EXISTS document_versions_by_invoice
  ON document_versions (invoice_id, version);

/*
 * A customer's standing orders — several of them, each with its own id and name.
 *
 * The key used to be the customer's own id, on the reading that "Opakování" was one
 * section holding one plan. The design is emphatic that it is not: the same school is
 * billed for a club monthly, a hall quarterly and a website yearly, listed side by side
 * in a panel and told apart by name. One row per customer could hold one schedule and one
 * price for all three.
 *
 * The ending is one row of three shapes, so the two columns that spell it out are
 * nullable and end_kind decides which one is read. A CHECK keeps the pair honest: a plan
 * that ends after twelve invoices must not also be carrying a date from an earlier edit.
 *
 * Dates are TEXT in ISO form, read back through Temporal. Columns rather than one JSON
 * blob, which is deliberate: a date serialised through JSON comes back as a string where
 * the type promises a PlainDate, and the mistake only surfaces at the first arithmetic.
 */
CREATE TABLE IF NOT EXISTS recurrence_plans (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  end_count INTEGER,
  end_kind TEXT NOT NULL,
  end_on TEXT,
  ended_at TEXT,
  ended_by TEXT,
  issued INTEGER NOT NULL,
  last_issued_on TEXT,
  name TEXT NOT NULL,
  order_number TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL,
  paused_at TEXT,
  paused_by TEXT,
  period TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  CHECK (
    (end_kind = 'after-count' AND end_count IS NOT NULL AND end_on IS NULL) OR
    (end_kind = 'on-date' AND end_on IS NOT NULL AND end_count IS NULL) OR
    (end_kind = 'when-switched-off' AND end_count IS NULL AND end_on IS NULL)
  )
) STRICT;

/* Every read of the recurrence tab is "this customer's plans", so it gets an index. */
CREATE INDEX IF NOT EXISTS recurrence_plans_customer ON recurrence_plans (customer_id);

/*
 * The lines every invoice the plan writes is made of. Replaced wholesale on save, the
 * same way an invoice's items are: an edit renumbers them.
 *
 * No line total, unlike invoice_items. A plan is not a document — the total is arithmetic
 * done at issue, and storing it here would be a second copy of a price that the design is
 * emphatic must have exactly one home.
 */
CREATE TABLE IF NOT EXISTS recurrence_items (
  recurrence_id TEXT NOT NULL REFERENCES recurrence_plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (recurrence_id, position)
) STRICT;

CREATE TABLE IF NOT EXISTS number_ledger (
  series TEXT NOT NULL,
  year INTEGER NOT NULL,
  sequence INTEGER NOT NULL,
  PRIMARY KEY (series, year)
) STRICT;

CREATE TABLE IF NOT EXISTS identity_counters (
  name TEXT PRIMARY KEY,
  next INTEGER NOT NULL
) STRICT;
