-- TCPC K5 — Editable Finance Categories

CREATE TABLE IF NOT EXISTS finance_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO finance_categories (id, name, sort_order) VALUES
  ('fundraising', 'Fundraising', 1),
  ('donations-grants', 'Donations & Grants', 2),
  ('spirit-wear', 'Spirit Wear', 3),
  ('classroom-grants', 'Classroom Grants', 4),
  ('community-events', 'Community Events', 5),
  ('student-enrichment', 'Student Enrichment', 6),
  ('teacher-appreciation', 'Teacher Appreciation', 7),
  ('operations-supplies', 'Operations & Supplies', 8);
