# Byoo security design

Email challenges use Redis with an expiration and bounded resend and attempt windows. Demo mode is a development-only provider. Browser access uses HttpOnly SameSite cookies, exact configured origins and CSRF checks. Android explicitly requests tokens and uses SecureStore. Rotated refresh credentials are stored as digests. Access tokens are linked to active server-side sessions. Requests receive sanitized error envelopes and correlation IDs.

Managed Neon Auth handles password verification. Byoo uses keyed digests for challenge and opaque identifier handling. Redis enforces atomic, expiring rate limits for sensitive routes. The inference client constructs paths from a fixed endpoint set, encodes query inputs and rejects redirects before sending traffic onward.

Actors may operate on their own consumer data. Backend middleware and service authorization enforce platform and simulated LBI roles separately. LBI mutations enforce assigned sector scope. Pool creation and updates validate geographic and catalogue constraints. Spatial SQL is parameterized and all critical lifecycle changes protect shared state with row locks. Payment simulators leave internal balances only. Operations log critical states in the same transaction as the changes. The ledger enforces conservation and prevents updates and deletes on existing postings.

Local test accounts and seed examples are synthetic. Do not expose a predictable development OTP in a hosted demo. Store service and release credentials in secret stores. Firebase private keys, authentication codes, bearer credentials and collection verification material belong outside logs and source history. Production financial processing and custody are outside the academic scope.
