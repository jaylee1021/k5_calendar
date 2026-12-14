-- TCPC K5 PTA Hub — Initial D1 Schema

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS event_categories (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  bg TEXT NOT NULL,
  text TEXT NOT NULL,
  border TEXT NOT NULL,
  dot TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  end_date TEXT,
  all_day INTEGER NOT NULL DEFAULT 0,
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL,
  category TEXT NOT NULL,
  grades_json TEXT NOT NULL DEFAULT '["K","1st","2nd","3rd","4th","5th"]',
  description TEXT NOT NULL DEFAULT '',
  organizer TEXT NOT NULL DEFAULT 'PTA Board',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);

CREATE TABLE IF NOT EXISTS signup_forms (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_open INTEGER NOT NULL DEFAULT 1,
  deadline TEXT,
  slots_json TEXT NOT NULL DEFAULT '[]',
  fields_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS signup_submissions (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  slot_id TEXT,
  respondent_name TEXT NOT NULL,
  respondent_email TEXT NOT NULL,
  responses_json TEXT NOT NULL DEFAULT '{}',
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (form_id) REFERENCES signup_forms(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submissions_form ON signup_submissions(form_id);
CREATE INDEX IF NOT EXISTS idx_submissions_event ON signup_submissions(event_id);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  category TEXT NOT NULL,
  amount REAL NOT NULL,
  event_id TEXT,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('cleared', 'pending')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON finance_transactions(date);

CREATE TABLE IF NOT EXISTS finance_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  fiscal_year TEXT NOT NULL,
  starting_balance REAL NOT NULL DEFAULT 0,
  fundraising_goal REAL NOT NULL DEFAULT 0,
  fundraising_goal_label TEXT NOT NULL DEFAULT '',
  category_budgets_json TEXT NOT NULL DEFAULT '{}'
);

