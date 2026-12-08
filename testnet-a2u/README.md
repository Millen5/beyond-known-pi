# Beyond Rewards — Testnet only

This directory is an isolated development workspace. No live payments are enabled.

## Prerequisites
- Confirm paired Testnet app outgoing wallet and possession of its signing credentials (never share them in chat or GitHub).
- Configure Testnet server API key and signing secret in backend secret storage only.
- Verify authenticated Pioneer identity using Pi Platform GET /v2/me; use verified UID, not a user-supplied address.
- Use five consenting distinct recipients with distinct Testnet wallets.

## Payment lifecycle
Persist a unique campaign/recipient claim before creating a payment. Create A2U payment using Pi Platform API, verify direction, recipient, source, amount and Testnet network, sign with the configured Testnet wallet, persist transaction hash before broadcast, then complete the Pi payment with txid. Reconcile incomplete or ambiguous payments before any retry. Never recreate a payment blindly. Require operator approval and a maximum of five 1 Test-Pi rewards; no Mainnet path.

## Deployment gates
Use durable storage and authenticated operator controls. Test with mocked API first, then verify wallet and domain configuration. Do not deploy or broadcast until credentials and consent are confirmed. Verify the Developer Portal requirement after completed payments.

References: https://developers.minepi.com/docs/api-reference/Platform and https://github.com/pi-apps/pi-sdk-integration-guide
