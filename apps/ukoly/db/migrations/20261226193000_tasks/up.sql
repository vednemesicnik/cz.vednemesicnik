-- The tasks of the boards, who solves them, their links and their history (#1846).

-- A task, named in its address by its board's key and its `number`. Its state is read off the
-- timestamps by precedence: cancelled, done, started, ready, and with none of them the backlog.
-- `position` orders the backlog and the tasks that are ready, each by itself; the other states are
-- ordered by time. `due_on` is a day in Prague (`2026-12-31`). Every change of the task but its
-- order raises `version`, which a form carries to tell that somebody was first. `form_hash` is a
-- SHA-256 of the form it was added with, its one-time key and what was written in it: the same form
-- sent twice adds one task, and one that came back and was written over adds another.
CREATE TABLE tasks (
  id TEXT PRIMARY KEY NOT NULL,
  board_id TEXT NOT NULL REFERENCES boards (id),
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  due_on TEXT,
  position INTEGER,
  created_by TEXT NOT NULL REFERENCES people (id),
  created_at TEXT NOT NULL,
  form_hash TEXT NOT NULL,
  ready_at TEXT,
  started_at TEXT,
  done_at TEXT,
  done_note TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  UNIQUE (board_id, number),
  UNIQUE (created_by, board_id, form_hash),
  CHECK (started_at IS NULL OR ready_at IS NOT NULL),
  CHECK (done_at IS NULL OR started_at IS NOT NULL),
  CHECK (cancelled_at IS NULL OR done_at IS NULL),
  CHECK (done_note IS NULL OR done_at IS NOT NULL),
  CHECK (cancel_reason IS NULL OR cancelled_at IS NOT NULL),
  CHECK ((position IS NULL) = (started_at IS NOT NULL OR cancelled_at IS NOT NULL))
) STRICT;

-- Who has taken a task on, one row for each; letting go deletes it.
CREATE TABLE solvers (
  task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people (id),
  taken_at TEXT NOT NULL,
  PRIMARY KEY (task_id, person_id)
) STRICT;

CREATE INDEX solvers_person_id ON solvers (person_id);

-- The links of a task in the order they were written, five at most. A link without a label shows
-- its address.
CREATE TABLE task_links (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 5),
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  label TEXT,
  UNIQUE (task_id, position)
) STRICT;

-- The history of a task, one row for each change, written in the transaction of the change and
-- never changed. `detail` is JSON of what the history shows beside the kind
-- (`app/domain/task-event.ts`).
CREATE TABLE task_events (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'created', 'edited', 'readied', 'backlogged', 'taken', 'let_go', 'removed', 'started',
    'stopped', 'done', 'reopened', 'cancelled', 'restored'
  )),
  person_id TEXT NOT NULL REFERENCES people (id),
  detail TEXT,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX task_events_task_id ON task_events (task_id);
CREATE INDEX task_events_person_id ON task_events (person_id);
