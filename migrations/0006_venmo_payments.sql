-- TCPC K5 — Dynamic Venmo Event Payments, Recent Handles (MRU), and Paid Tracker

ALTER TABLE signup_forms ADD COLUMN payment_json TEXT;

ALTER TABLE signup_submissions ADD COLUMN is_paid INTEGER NOT NULL DEFAULT 0;
ALTER TABLE signup_submissions ADD COLUMN paid_at TEXT;

CREATE TABLE IF NOT EXISTS venmo_handles (
  handle TEXT PRIMARY KEY,
  recipient_name TEXT NOT NULL DEFAULT '',
  last4_digits TEXT NOT NULL DEFAULT '',
  last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO venmo_handles (handle, recipient_name, last4_digits, last_used_at)
VALUES ('@TCPCk5', 'TCPC K5', '', datetime('now'));
