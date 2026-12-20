CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  notice_email TEXT
) STRICT;

INSERT INTO settings (id, notice_email) VALUES (1, NULL);
