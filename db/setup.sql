-- Run once to create the accounts table.
-- Usage: psql -d bank_account_db -f db/setup.sql

CREATE TABLE IF NOT EXISTS accounts (
  id         SERIAL PRIMARY KEY,
  balance    NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_open    BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);
