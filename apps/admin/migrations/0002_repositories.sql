-- Repositories (ArchivesSpace: repository): several holding institutions in one database,
-- each with its own publish switch. A record is public only when its repository is published,
-- and it and every ancestor are published.
--
-- The repository is stored on top-level records only (children follow their root through root_id),
-- so moving records inside a collection costs no extra writes. No index on repository_id:
-- the collection list already reads top-level records through records_parent.
CREATE TABLE repositories (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE records ADD COLUMN repository_id INTEGER REFERENCES repositories(id);

-- Existing data goes into one published repository, so the public site shows what it showed before.
-- New repositories start unpublished.
INSERT INTO repositories (id, code, name, published) VALUES (1, 'main', 'Main repository', 1);
UPDATE records SET repository_id = 1 WHERE parent_id IS NULL;
