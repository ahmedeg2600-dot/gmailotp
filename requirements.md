# gmailotp Requirements

## Product scope
- Customer-facing brand: **gmailotp**. Customer UI is English and Simplified Chinese only.
- Catalog prices include the required hidden $0.02 margin; do not disclose the markup or call the catalog “Live Catalog.” The home intro is exactly “Browse Gmail OTP services”; the hero panel remains removed.
- Display **Server 1** and **Server 2** only where needed. Sanitize service labels to remove domains or integration-specific names. Never expose original-site identities/URLs, credentials, raw service IDs, original prices, FX vendor identity, or markup details in customer UI, `/api/catalog`, API documentation, or logs. Public service IDs must be opaque; public prices are final USD prices only.

## Customer accounts and sessions
- Approved: replace Manus OAuth customer login with app-owned Better Auth username + email + password accounts using the username plugin and Drizzle MySQL adapter. Email verification is disabled; do not send email. Existing Manus OAuth users do not migrate and must register new local accounts.
- Better Auth owns password hashing, account records, sessions, and its cookie. Do not hand-write password handling or read/write `webdev_app_session`. Require `Secure` and `SameSite=None` behind the HTTPS platform proxy and trust forwarded headers only as needed.
- Sign-in accepts either the registered username or email. `/account` must detect and clearly show an already-authenticated session instead of presenting a misleading second sign-in form.
- Configure only the approved Preview origin: `https://8328-ie3qh8ao5ol2uu6apqx0u-772ce7cb.sg1.manus.computer`. No production or custom origins are approved.
- Registrations always receive `user`; no dev bypass, test identity, first-user promotion, hardcoded admin email, or customer-controlled role assignment.
- Owner provided `GMAILOTP_ADMIN_BOOTSTRAP_TOKEN` via the secure WebDev secret card; it is configured. Never read, print, log, persist, or reveal its value. A bootstrap must avoid storing the raw token, compare safely, atomically claim exactly one admin, and disable claims after success. Expose the claim page only when no admin exists.
- **Implementation status:** Better Auth account/session wiring, username-or-email sign-in, active-session status on `/account`, the admin bootstrap flow, and server-side role checks are implemented. Isolated E2E verified sign-up, username/email sign-in, role isolation, one-time bootstrap, and account deletion safeguards. Password-reset issuance has not been implemented because the native token-storage behavior conflicts with the no-plaintext requirement.

## Support password recovery
- Reset issuance is allowed only to an authorized admin after manually validating identity and recording the validation basis; an unverified email is not identity proof.
- Use Better Auth's native reset flow; require random, short-lived, single-use tokens, atomic consumption, no plaintext logging/persistence, and session revocation where supported. Do not send reset emails. Reveal a link/token once for controlled delivery. Better Auth 1.7.32 stores the native reset token in `auth_verifications` before the delivery callback; keep reset issuance disabled until a hash-only-compatible design or an explicit change to the no-plaintext requirement is approved. Do not implement custom password handling.
- Never return credential records, password hashes, or reset material in account listings. Admin access and reset issuance must be server-authorized on every operation.

## Admin dashboard
- Admin-only bilingual (`EN` / `简体中文`) `/admin` view: accounts (username/email/created date), wallets, top-ups, and append-only ledger. The admin link is hidden from non-admin users; direct access remains server-protected. Do not treat unverified email as identity proof.
- Admins can set, change, or remove one percentage discount per regular user (applies across services). Personalized prices are private to that signed-in user and must not enter `/api/catalog`, its shared cache, or another user's response. Because checkout/orders are disabled, any discount shown now is a non-binding preview only; enforce it server-side when ordering is later enabled.
- Admins can permanently delete regular accounts only when no top-up or ledger history exists. The current admin cannot delete themself, admin accounts are protected, all delete operations require an explicit confirmation, and financial history remains append-only.
- Provide an English/Simplified Chinese `/contact` form asking for username and a problem description. Do not email the user or send an automatic reply; show only a neutral submission confirmation. Keep messages private to administrators in `/admin`, limit input size and submission rate, and warn users not to include passwords or API keys.
- Show honest empty/disabled states. No payment handling, wallet credits/debits, supplier actions, or role editing in this phase. Enforce authorization on every server API.

## Orders, API, wallet, and payment
- Live ordering, order polling, customer API-key issuance, wallet changes, checkout, settlement, and supplier-refund processing are not enabled or implemented.
- Wallet denomination is USD and balance must derive from durable append-only ledger entries using fixed-precision arithmetic, never floating point.
- Intended future funding route is hosted BlockBee checkout for USDT on BSC (BEP20). Never credit from redirects. Future settlement requires raw-byte signature validation, trusted payment evidence, payment/amount matching, and atomic idempotency. No provider/payment operations in this work.

## Security and validation
- Never inspect, print, log, commit, send to the browser, or use provider credentials or the bootstrap token in tests.
- Use `manus-webdev-test` for migration replay and test writes. Every new migration to the shared managed database requires separate explicit approval; prior approval covered only the migrations already applied.
- **Migration status:** previous migrations are applied to shared Preview, and the owner has since created an account and confirmed it appears as admin. Do not assume the database is empty. GitHub and Vercel are not connected; no deployment or additional database migration is authorized by this status note.
- `pnpm check`, `pnpm build`, all 133 unit tests, and the expanded isolated account/admin E2E pass after the login and account-deletion changes. The local Preview server returns 200 for health/account/admin routes; recent sign-in logs showed `User not found` and `Invalid password`, not a server startup/database failure. The Better Auth secret was replaced for Development/Preview through the protected flow; never read or reveal it. New discount and contact-message tables still require isolated migration testing and separate approval before applying to shared Preview.
