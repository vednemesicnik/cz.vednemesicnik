/*
 * The inverse: every table this migration created, dropped.
 *
 * Written in reverse dependency order so that a child is gone before the parent it
 * references, which is what lets the rollback run with `PRAGMA foreign_keys = ON`
 * rather than needing the enforcement turned off around it. Indexes go with their
 * tables, so none are named here.
 *
 * This empties the database. It exists because a migration without a down script is a
 * migration the runner refuses to roll back at all, and the initial one is the least
 * likely to be rolled back and the most embarrassing to be unable to.
 */

DROP TABLE IF EXISTS identity_counters;
DROP TABLE IF EXISTS number_ledger;
DROP TABLE IF EXISTS recurrence_items;
DROP TABLE IF EXISTS recurrence_plans;
DROP TABLE IF EXISTS document_versions;
DROP TABLE IF EXISTS invoice_events;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS invoice_items;
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS issuing_parties;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS settings;
