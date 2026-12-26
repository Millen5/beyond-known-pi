# Owner-operated Testnet payments only

The operator preflight is read-only and authenticates with a separate high-entropy token. It verifies that the configured App Wallet seed derives the fixed public key; an empty incomplete-payment list does not prove API network scope.

The payment path is disabled unless a separate 256-bit execution token is configured in Render. Every execution requires an explicit owner-authorized slot and confirmation. The server never accepts arbitrary destinations, source, network, or amount. The PostgreSQL ledger snapshots the five existing registrations; a claim commits before creating a Pi payment, then payment ID and signed transaction hash persist before submission. Only the Testnet chain is used, and every Pi payment and chain operation must match the verified UID, fixed source, claimed wallet, exact amount, and expected network. A fee over 0.1 Test-Pi is refused.

A failure after reservation blocks the campaign. Do not delete/reset rows, resubmit transactions, or create another payment blindly. Reconcile the Pi payment record and Testnet transaction by ID/hash; a completed row requires verified on-chain payment and the Pi server completion status. The API creates payments one at a time. Registration success alone is not a completed transaction.

Store all API keys, signing seeds, and operator tokens only through Render's secret configuration. Never put them in the repository, client HTML, URL, or a chat. No transfers occur at deployment or startup.
