-- TCPC K5 — Editable Payment Methods

CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO payment_methods (id, name, sort_order) VALUES
  ('card-square', 'Card / Square', 1),
  ('venmo', 'Venmo', 2),
  ('check', 'Check', 3),
  ('online-portal', 'Online Portal', 4),
  ('cash', 'Cash', 5),
  ('bank-transfer', 'Bank Transfer', 6);
