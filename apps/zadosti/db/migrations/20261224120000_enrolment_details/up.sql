-- What an enrolment to the newsroom holds beside `requests`, one row for each (#1687): the phone
-- the editors-in-chief reach the applicant on, with the spaces as they were typed. What the
-- applicant would like to do is the request's `message`. Deleted with its request.
CREATE TABLE enrolment_details (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  phone TEXT NOT NULL CHECK (length(phone) BETWEEN 9 AND 40)
) STRICT;
