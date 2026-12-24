# Production launch checklist

This checklist distinguishes a static frontend launch from a multi-user financial application. GitHub Pages serves static files only; it does not provide application accounts, private per-user storage, server-side secrets, or broker order execution.

## Current demo boundary

- [x] Static frontend can be hosted on GitHub Pages.
- [x] Synthetic price series and in-memory paper simulation.
- [x] No broker credentials or real order endpoint.
- [ ] No account registration, sign-in, or cross-device persistence.
- [ ] No live data, live trading, or support for multiple users.
- [x] Optional local-server AI explanation UI and server-side endpoint; not enabled on public Pages.
- [ ] Public AI backend deployment, private provider key, user authentication, and abuse/cost controls.

## Before inviting users to the public demo

- [ ] Choose a license and confirm ownership of all code, assets, fonts, and names.
- [ ] Add a privacy notice, terms of use, risk disclosure, and contact/support channel.
- [ ] Make the synthetic-data and simulation-only disclaimer prominent on every entry path.
- [ ] Test current Chrome, Safari, Firefox, mobile layouts, keyboard navigation, and screen readers.
- [ ] Add automated CI checks and a Pages deployment workflow; protect the default branch.
- [ ] Add error reporting that does not capture credentials or financial account data.
- [ ] Review dependency, content-security, and static-site security settings.
- [ ] Add a clear way to report issues and take the demo offline.

## Before adding user accounts or shared access

- [ ] Select a backend/authentication provider (for example, Supabase Auth) and verify its data residency, privacy terms, pricing, and applicable Colombian requirements.
- [ ] Deploy the AI endpoint behind authenticated, rate-limited server infrastructure; set provider keys as server secrets and configure a hard spend limit.
- [ ] Define the account model: individual users only, or users belonging to shared teams/workspaces.
- [ ] Require verified email, secure recovery, MFA for privileged access, session expiry, and account deletion/export.
- [ ] Store private user data only on the backend; never put service-role keys or broker secrets in frontend code or GitHub Pages.
- [ ] Enforce authorization server-side and with database row-level security; test cross-user and cross-workspace isolation.
- [ ] Define data retention, backups, incident response, abuse controls, rate limits, and audit logs.
- [ ] Add consent, privacy notice, terms, support contacts, and a process for data-subject requests before onboarding users.
- [ ] Keep the app simulation-only until broker/API permissions, legal obligations, risk controls, and independent operational review are complete.

## Before any live trading

- [ ] Confirm broker eligibility in Colombia, supported instruments/exchanges, automation/API permissions, fees, market-data licensing, and account tax requirements directly with the broker.
- [ ] Separate the strategy service from the browser frontend. Never send broker secrets to a browser.
- [ ] Require explicit per-user authorization and revocable, least-privilege broker credentials.
- [ ] Implement server-side symbol allowlists, position/order caps, cash-only mode, daily loss limits, duplicate-order/idempotency protection, and a global kill switch.
- [ ] Reconcile submitted orders and fills with broker state; handle disconnects, retries, partial fills, market closures, and stale quotes.
- [ ] Independently test backtests for look-ahead bias, survivorship bias, realistic fees, slippage, and out-of-sample performance.
- [ ] Run paper trading and operational drills for an agreed observation period before considering a limited live pilot.
- [ ] Obtain qualified legal/compliance review for the jurisdictions and services involved. Do not market returns as guaranteed.

## Suggested release stages

1. **Public static demo:** GitHub Pages, synthetic data, no user data.
2. **Private beta:** backend identity and per-user paper portfolios with strict access isolation.
3. **Broker-connected paper mode:** only after broker approval, secure server-side integration, and operational monitoring.
4. **Limited live pilot:** only after explicit user authorization, legal/compliance review, tested guardrails, and a kill-switch exercise.
