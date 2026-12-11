-- Units of description at every level (ArchivesSpace: resource + archival_object).
CREATE TABLE records (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES records(id),
  root_id INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  level TEXT NOT NULL,
  identifier TEXT,
  title TEXT NOT NULL,
  date_expression TEXT,
  date_begin TEXT,
  date_end TEXT,
  extent TEXT,
  creator_note TEXT,
  scope_content TEXT,
  arrangement TEXT,
  access_conditions TEXT,
  reproduction_conditions TEXT,
  custodial_history TEXT,
  notes TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
-- Indexes are kept to a minimum: every index adds to D1's "rows written" count.
CREATE INDEX records_parent ON records(parent_id, position);
CREATE INDEX records_root ON records(root_id);

CREATE TABLE agents (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  dates TEXT,
  description TEXT,
  authority_uri TEXT
);

CREATE TABLE subjects (
  id INTEGER PRIMARY KEY,
  term TEXT NOT NULL,
  scheme TEXT,
  authority_uri TEXT
);

CREATE TABLE record_agents (
  record_id INTEGER NOT NULL REFERENCES records(id),
  agent_id INTEGER NOT NULL REFERENCES agents(id),
  role TEXT NOT NULL,
  PRIMARY KEY (record_id, agent_id, role)
);
CREATE INDEX record_agents_agent ON record_agents(agent_id);

CREATE TABLE record_subjects (
  record_id INTEGER NOT NULL REFERENCES records(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  PRIMARY KEY (record_id, subject_id)
);
CREATE INDEX record_subjects_subject ON record_subjects(subject_id);

CREATE TABLE digital_objects (
  id INTEGER PRIMARY KEY,
  record_id INTEGER NOT NULL REFERENCES records(id),
  position INTEGER NOT NULL DEFAULT 0,
  title TEXT,
  r2_key TEXT,
  url TEXT,
  mime TEXT,
  size INTEGER,
  published INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX digital_objects_record ON digital_objects(record_id, position);

-- Full-text search. The trigram tokenizer gives substring matching for Japanese
-- (katakana partial words, ordered kanji), which ArchivesSpace's default Solr setup lacks.
-- Queries shorter than 3 characters fall back to LIKE in the API.
CREATE VIRTUAL TABLE records_fts USING fts5(
  title, identifier, creator_note, scope_content, notes,
  content='records', content_rowid='id', tokenize='trigram'
);
CREATE TRIGGER records_ai AFTER INSERT ON records BEGIN
  INSERT INTO records_fts(rowid, title, identifier, creator_note, scope_content, notes)
  VALUES (new.id, new.title, new.identifier, new.creator_note, new.scope_content, new.notes);
END;
CREATE TRIGGER records_ad AFTER DELETE ON records BEGIN
  INSERT INTO records_fts(records_fts, rowid, title, identifier, creator_note, scope_content, notes)
  VALUES ('delete', old.id, old.title, old.identifier, old.creator_note, old.scope_content, old.notes);
END;
-- Only re-index when a searchable column changes, so reordering does not cost FTS writes.
CREATE TRIGGER records_au AFTER UPDATE OF title, identifier, creator_note, scope_content, notes ON records BEGIN
  INSERT INTO records_fts(records_fts, rowid, title, identifier, creator_note, scope_content, notes)
  VALUES ('delete', old.id, old.title, old.identifier, old.creator_note, old.scope_content, old.notes);
  INSERT INTO records_fts(rowid, title, identifier, creator_note, scope_content, notes)
  VALUES (new.id, new.title, new.identifier, new.creator_note, new.scope_content, new.notes);
END;
