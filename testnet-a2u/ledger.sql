-- SQLite schema for isolated Testnet campaign. No transaction submission.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS reward_claims (
  slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 1 AND 5),
  uid TEXT NOT NULL UNIQUE,
  wallet TEXT NOT NULL UNIQUE,
  amount_stroops INTEGER NOT NULL DEFAULT 10000000 CHECK(amount_stroops=10000000),
  network TEXT NOT NULL DEFAULT 'Pi Testnet' CHECK(network='Pi Testnet'),
  state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','creating','created','signed','submitted','completed','reconcile')),
  payment_id TEXT UNIQUE,
  txid TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(state NOT IN ('created','signed','submitted','completed') OR payment_id IS NOT NULL),
  CHECK(state NOT IN ('signed','submitted','completed') OR txid IS NOT NULL)
);
-- Reserve under BEGIN IMMEDIATE and commit before external API calls.
-- Never delete or reuse slots after an ambiguous response.
-- Durable storage required; do not deploy on an ephemeral filesystem.
