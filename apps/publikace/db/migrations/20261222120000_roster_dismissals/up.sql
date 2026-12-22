-- An address the editors-in-chief decided not to propose for the newsroom roster (#1590), and the
-- kind of contribution it was decided for: an article, or artworks. The proposals themselves are
-- worked out from the articles and the batches whenever they are read, so nothing else about them
-- is kept, and neither is a name here nor who decided.
--
-- `email` is lower-cased, as `roster_emails` keeps it. A row holds for twelve months from
-- `dismissed_at` and is then deleted. An erasure from the roster writes one of each kind for
-- an address that stands at a recent contribution, so the app does not propose the person at once.
CREATE TABLE roster_dismissals (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  contribution TEXT NOT NULL CHECK (contribution IN ('article', 'artworks')),
  dismissed_at TEXT NOT NULL,
  UNIQUE (email, contribution)
) STRICT;
