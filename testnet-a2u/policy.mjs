// Testnet-only reward policy. No signing or broadcasting in this module.
export const NETWORK = "Pi Testnet";
export const REWARD = 1;
export const LIMIT = 5;
export function planReward({user, paymentNetwork, claims, approved, expectedWallet}) {
  if (paymentNetwork !== NETWORK) throw new Error("Testnet only");
  if (approved !== true) throw new Error("Operator approval required");
  if (!user?.uid || !user?.wallet || user.verified !== true) throw new Error("Verified recipient required");
  if (!expectedWallet || expectedWallet === user.wallet) throw new Error("Invalid recipient");
  if (!Array.isArray(claims)) throw new Error("Persistent claim state required");
  if (claims.length >= LIMIT) throw new Error("Campaign limit reached");
  if (claims.some(c => c.uid === user.uid || c.wallet === user.wallet)) throw new Error("Duplicate recipient");
  return Object.freeze({uid:user.uid,wallet:user.wallet,amount:REWARD,network:NETWORK,source:expectedWallet});
}
// Caller must reserve UID and wallet atomically in durable storage before creating
// a Pi payment. This pure policy is not a substitute for a transactional ledger.
