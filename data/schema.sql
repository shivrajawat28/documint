CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'mentor', 'administrator')),
  created_at TEXT NOT NULL
);

CREATE TABLE document_requests (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  owner_role TEXT NOT NULL,
  sector_key TEXT NOT NULL,
  sector_code TEXT NOT NULL,
  doc_type TEXT NOT NULL,
  template_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_review', 'approved', 'changes_requested')),
  approval_note TEXT,
  reviewer_id TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sector_templates (
  id TEXT PRIMARY KEY,
  sector_key TEXT NOT NULL,
  sector_code TEXT NOT NULL,
  template_name TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
