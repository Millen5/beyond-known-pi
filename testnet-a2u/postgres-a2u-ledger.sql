-- Install once in the private Neon database. Never remove a row to retry a payment.
CREATE TABLE IF NOT EXISTS beyond_rewards.a2u_testnet_ledger (
 slot smallint PRIMARY KEY CHECK(slot BETWEEN 1 AND 5),
 uid text NOT NULL UNIQUE,
 wallet text NOT NULL UNIQUE CHECK(wallet ~ '^G[A-Z2-7]{55}$'),
 source text NOT NULL DEFAULT 'GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL'
 CHECK(source='GAS4EEMTJK5NXP4SWNEWSRX2IM2AKR3GDSUSGD5QCFVN72R64SUGGCDL' AND source<>wallet),
 network text NOT NULL DEFAULT 'Pi Testnet' CHECK(network='Pi Testnet'),
 amount numeric(10,7) NOT NULL DEFAULT 1 CHECK(amount=1),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','creating','created','signed','submitted','completed','blocked')),
 payment_id text UNIQUE,
 txid text UNIQUE CHECK(txid IS NULL OR txid ~ '^[a-f0-9]{64}$'),
 failure_stage text,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(state NOT IN ('created','signed','submitted','completed') OR payment_id IS NOT NULL),
 CHECK(state NOT IN ('signed','submitted','completed') OR txid IS NOT NULL)
);
INSERT INTO beyond_rewards.a2u_testnet_ledger(slot,uid,wallet)
 SELECT i.slot,p.uid,i.wallet FROM beyond_rewards.invitations i JOIN beyond_rewards.pending_candidates p ON p.claimed_wallet=i.wallet
 WHERE (SELECT count(*) FROM beyond_rewards.invitations)=5
 AND (SELECT count(*) FROM beyond_rewards.pending_candidates)=5
 ON CONFLICT(slot) DO NOTHING;
