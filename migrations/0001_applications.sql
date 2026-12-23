CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY,
  first_field TEXT NOT NULL,
  second_field TEXT NOT NULL,
  consent INTEGER NOT NULL CHECK (consent = 1),
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
