-- Levels that moderators "send" (suggest for a rating), shown by the Sent search button.
CREATE TABLE IF NOT EXISTS sends (level_id INTEGER PRIMARY KEY, who TEXT NOT NULL, at INTEGER NOT NULL);
