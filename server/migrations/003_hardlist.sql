-- The Hard List: the staff rank the hardest levels.
CREATE TABLE IF NOT EXISTS hardlist (level_id INTEGER PRIMARY KEY, position INTEGER NOT NULL, video TEXT, added INTEGER NOT NULL, who TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS hardlist_position ON hardlist (position);
