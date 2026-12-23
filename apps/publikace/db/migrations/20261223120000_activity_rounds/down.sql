-- Undoes `up.sql`.

ALTER TABLE roster_people DROP COLUMN confirmed_on;

DROP TABLE activity_notices;
DROP TABLE activity_rounds;
