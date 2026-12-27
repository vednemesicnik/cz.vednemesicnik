-- What is left of a task an administrator deleted (#1905): the board and the number it had, who
-- deleted it, when and why, and nothing of its content. The board's archive explains by it a number
-- that is missing. `number` stays taken, since `boards.next_number` never goes back.
CREATE TABLE deleted_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  board_id TEXT NOT NULL REFERENCES boards (id),
  number INTEGER NOT NULL,
  deleted_by TEXT NOT NULL REFERENCES people (id),
  reason TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  UNIQUE (board_id, number)
) STRICT;

CREATE INDEX deleted_tasks_deleted_by ON deleted_tasks (deleted_by);
