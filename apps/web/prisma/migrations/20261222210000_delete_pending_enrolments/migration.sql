-- The enrolments nobody confirmed (#389): the form is in Žádosti, no page confirms them any more
-- and no sweep deletes them, so the personal details in "payload" would stay for good.
DELETE FROM "Verification" WHERE "type" = 'editorial-board-enrolment';
