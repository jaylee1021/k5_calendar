-- TCPC K5 PTA Hub — School Years & Multi-Year Finance Rollover

CREATE TABLE IF NOT EXISTS school_years (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 0,
  starting_balance REAL NOT NULL DEFAULT 0,
  fundraising_goal REAL NOT NULL DEFAULT 0,
  fundraising_goal_label TEXT NOT NULL DEFAULT '',
  category_budgets_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Seed 2026-2027 school year from existing finance_settings if present
INSERT OR IGNORE INTO school_years (
  id,
  label,
  start_date,
  end_date,
  is_current,
  starting_balance,
  fundraising_goal,
  fundraising_goal_label,
  category_budgets_json
)
SELECT
  '2026-2027',
  '2026–2027',
  '2026-08-01',
  '2027-07-31',
  1,
  starting_balance,
  fundraising_goal,
  fundraising_goal_label,
  category_budgets_json
FROM finance_settings
WHERE id = 1;

-- Fallback seed if finance_settings was empty
INSERT OR IGNORE INTO school_years (
  id,
  label,
  start_date,
  end_date,
  is_current,
  starting_balance,
  fundraising_goal,
  fundraising_goal_label,
  category_budgets_json
) VALUES (
  '2026-2027',
  '2026–2027',
  '2026-08-01',
  '2027-07-31',
  1,
  6420.00,
  20000.00,
  'Playground Shade & STEM Lab Fund',
  '{"Classroom Grants":4500,"Community Events":3200,"Student Enrichment":3500,"Teacher Appreciation":1800,"Spirit Wear":1200,"Operations & Supplies":900}'
);

-- Scope finance transactions to a school year
ALTER TABLE finance_transactions ADD COLUMN school_year_id TEXT NOT NULL DEFAULT '2026-2027';

CREATE INDEX IF NOT EXISTS idx_transactions_school_year ON finance_transactions(school_year_id, date);
