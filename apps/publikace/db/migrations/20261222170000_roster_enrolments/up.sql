-- Enrolments to the newsroom accepted in Žádosti and written to the roster here (#1686). A row keeps
-- what the acceptance wrote, so that the same enrolment sent again, after an answer that was lost,
-- writes nothing and is answered the same.
--
-- `request_id` is the enrolment's ID in Žádosti, which says nothing of the person. `outcome` is
-- whether the person was `new` on the roster, `returned` to the newsroom or was a `member` already.
-- The row stays without the person once they are erased from the roster, so that the enrolment sent
-- again does not bring them back.
CREATE TABLE roster_enrolments (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  person_id TEXT REFERENCES roster_people (id) ON DELETE SET NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('new', 'returned', 'member')),
  accepted_at TEXT NOT NULL
) STRICT;

CREATE INDEX roster_enrolments_person_id ON roster_enrolments (person_id);

-- The roles chosen at the acceptance, whether or not the person already had them.
CREATE TABLE roster_enrolment_roles (
  enrolment_id TEXT NOT NULL REFERENCES roster_enrolments (id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roster_roles (id),
  PRIMARY KEY (enrolment_id, role_id)
) STRICT;

CREATE INDEX roster_enrolment_roles_role_id ON roster_enrolment_roles (role_id);
