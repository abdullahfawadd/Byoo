# Byoo development

Follow the contracts in `docs/api/contract.md` and the approved rules in `docs/source`. Use integer paisa throughout. Stripe sandbox is the only active checkout provider. Preserve historical simulation data. Keep live payments, supplier integrations and live transfers disabled. Never equate local ledger allocation with provider settlement or legal escrow.

The primary integrator owns shared packages, the lockfile, root configuration, documentation and release coordination. Each workstream owns its app or service subtree. Run the relevant automated tests before integrating and record what actually ran.
