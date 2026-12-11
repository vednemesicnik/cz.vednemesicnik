-- The overview and the archive of one's meetings (#1353) read the meetings a person is invited to
-- by their address; the unique `(meeting_key, email)` cannot serve a lookup by address alone.
CREATE INDEX invitees_email ON invitees (email);
