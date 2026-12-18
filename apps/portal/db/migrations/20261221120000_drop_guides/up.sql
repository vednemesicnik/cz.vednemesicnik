-- The guides leave Portál for an app of their own, Dokumenty (#1546, #1547), and take their
-- tables with them. Portál was never deployed, so no production database holds a guide; the
-- schema they had is this migration's `down.sql`, and the parked code in
-- `apps/dokumenty/from-portal/` keeps their first migration. The events go first, since they refer
-- to the guides.
DROP TABLE guide_events;
DROP TABLE guides;
