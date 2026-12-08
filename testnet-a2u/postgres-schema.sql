-- Dedicated Beyond Rewards Testnet database only. Do not run in other projects.
CREATE SCHEMA IF NOT EXISTS beyond_rewards;
REVOKE ALL ON SCHEMA beyond_rewards FROM PUBLIC;
CREATE TABLE IF NOT EXISTS beyond_rewards.invitations (
 wallet text PRIMARY KEY CHECK(wallet ~ '^G[A-Z2-7]{55}$'),
 slot integer NOT NULL UNIQUE CHECK(slot BETWEEN 1 AND 5),
 code_hash text NOT NULL UNIQUE CHECK(code_hash ~ '^[a-f0-9]{64}$')
);
CREATE TABLE IF NOT EXISTS beyond_rewards.pending_candidates (
 uid text PRIMARY KEY CHECK(length(uid) BETWEEN 1 AND 256),
 claimed_wallet text NOT NULL UNIQUE REFERENCES beyond_rewards.invitations(wallet),
 consented_at timestamp NOT NULL
);
REVOKE ALL ON ALL TABLES IN SCHEMA beyond_rewards FROM PUBLIC;
