# Plan: Xendit payment gateway for workspace plans

## Context
`docs/plans/pricing_model.md` sets the pricing: one flat Rupiah price per workspace, by member band
(Gratis 1–8, Tim 9–15 at Rp 299.000, Tumbuh 16–30, Skala 31–50, 50+ 51–100). Annual billing costs 10×
the monthly price, and a lapsed payment only soft-locks the workspace. Its rollout step 2 is "Payment
gateway: Xendit or Midtrans … with a webhook that sets `paid_until`". This plan picks Xendit and
describes that integration.

Current state: nothing billing-related exists in the code. `workspaces` has no plan or paid-until
columns (`packages/database/src/schema.ts:118`). Invites are not limited
(`apps/web/src/lib/server/invitations.ts`). The only API route is `api/search`. The band table is
hard-coded in `apps/web/src/app/(marketing)/harga/page.tsx:8`. So pricing step 1 (seat limits) is a
prerequisite and is included here as Phase A.

Intended outcome: a workspace Admin chooses a band and a monthly or annual cycle, then pays on
Xendit's hosted checkout (QRIS, virtual account, e-wallet or card). A verified webhook extends
`paid_until`, and seat limits follow the paid band automatically, with no manual activation.

## Key decisions
- **Xendit Invoice API (hosted checkout)**, `POST https://api.xendit.co/v2/invoices`. It is not
  Xendit Recurring/Subscriptions. QRIS and VA, the main Indonesian methods, cannot be auto-debited,
  and a single invoice page covers every channel without building UIs per method. Renewal works by
  emailing a new invoice before `paid_until`, which matches the pricing doc's advice to encourage
  annual billing.
- **No SDK.** A thin `fetch` client with Basic auth (the secret key as the username) keeps
  dependencies small and is easy to mock in tests.
- **The webhook is the source of truth.** The success redirect only shows "waiting for
  confirmation". The webhook handler checks `x-callback-token` and then **re-fetches the invoice**
  with `GET /v2/invoices/{id}` before granting anything.
- **Idempotent and transactional.** Each local invoice row has a unique `external_id`, sent to
  Xendit along with an `x-idempotency-key` header. Applying a payment locks the workspace row
  (`FOR UPDATE`) and does nothing if that invoice is already `paid`.
- **Period rules:**
  - New or renewal: the period starts at `max(now, paid_until)` and runs 1 month or 12 months.
  - Upgrade mid-period: charge the prorated difference, `(newPrice − oldPrice) × remainingDays /
    periodDays`, rounded up to Rp 1.000. `paid_until` stays the same.
  - Downgrade: takes effect at the next renewal, and only if active members fit the new band.
- **Grace and soft lock.** The effective band is the paid band while
  `now ≤ paid_until + 3 days grace`, and Gratis (8 seats) after that. Nothing is deleted and nothing
  stops working. Only new invites are blocked when members plus pending invites reach the limit.
- Storage add-ons are **out of scope** until native uploads exist. The invoice table gets a `kind`
  column so add-ons can be added later without a migration redesign.

## Phase A: Plan model and seat limits (prerequisite)
1. **Shared plan catalog.** Add `apps/web/src/lib/billing/plans.ts` with no server imports, so
   marketing pages can use it. It defines `bands` (id `gratis|tim|tumbuh|skala|besar`, label,
   `seatLimit`, `monthlyIdr`, `storageGb`), plus `priceFor(band, interval)` (annual = 10× monthly)
   and `bandForMembers(n)`. Refactor `harga/page.tsx` to import it instead of its local `plans`.
2. **Migration `0021_workspace_billing.sql`**, generated with `npm run db:generate` from the schema
   changes:
   - `workspaces`: add `plan_band` (enum, default `gratis`), `billing_interval` (`month|year`, null),
     `paid_until` (timestamptz, null) and `pending_band` (null, for downgrades at renewal).
   - New table `billing_invoices`:
     - identifiers: `id`, `workspace_id` FK, `external_id` unique, `xendit_invoice_id` unique,
       `created_by` FK users;
     - what is billed: `kind` (`subscription|upgrade|renewal`), `band`, `interval`, `amount_idr`;
     - state: `status` (`pending|paid|expired|failed`), `invoice_url`, `period_start`,
       `period_end`, `expires_at`;
     - payment details: `paid_at`, `payment_method`, `payment_channel`;
     - audit: `raw` jsonb, `created_at`.
   - New table `billing_webhook_events`: `id`, `xendit_invoice_id`, `status`, `payload` jsonb,
     `received_at`, `processed_at`, `error`. It provides an audit trail and makes replays safe.
3. **Seat enforcement** in `apps/web/src/lib/server/invitations.ts`:
   - `inviteToTeam` checks active members plus unexpired pending invites against the effective seat
     limit. If the workspace is full, it throws a `ServiceError`
     (`apps/web/src/lib/server/errors.ts`) with the message "Workspace penuh (8/8 orang). Upgrade
     paket untuk mengundang anggota baru."
   - `acceptInvitation` runs the same count again inside its transaction, after locking the
     workspace row.
   - Add an `effectiveBilling(workspace, now)` helper in `apps/web/src/lib/server/billing.ts`.

## Phase B: Xendit integration
1. **Env and config.** Add these to `render.yaml` with `sync: false` and document them in
   `docs/DEPLOYMENT.md`:
   - `XENDIT_SECRET_KEY` (`xnd_development_…` in dev, `xnd_production_…` in prod);
   - `XENDIT_WEBHOOK_TOKEN` (from Dashboard → Settings → Webhooks);
   - `BILLING_ENABLED` (a feature flag, so the UI stays hidden until the business account passes
     verification).
2. **Client** `apps/web/src/lib/server/xendit.ts`:
   - `createInvoice({ externalId, amount, payerEmail, description, items, successRedirectUrl,
     failureRedirectUrl })` sends `currency: "IDR"`, `locale: "id"`, `invoice_duration: 86400`
     (24 hours) and `x-idempotency-key: externalId`.
   - `getInvoice(id)` re-fetches an invoice.
   - Responses are parsed with zod. Non-2xx responses throw a `XenditError` without leaking the key.
3. **Billing service** `apps/web/src/lib/server/billing.ts`:
   - `getWorkspaceBilling(workspaceId)` returns the band, effective band, seats used and limit,
     `paid_until` and invoice history.
   - `quoteCheckout(workspaceId, band, interval)` returns `{ kind, amount, periodStart, periodEnd }`
     using the period rules above. It rejects a band smaller than the current active member count.
   - `startCheckout(userId, input)`:
     - requires the workspace `Admin` role, using the same check style as `inviteToTeam`;
     - reuses an unexpired pending invoice that has the same band, interval and amount;
     - otherwise inserts a `pending` row, calls `createInvoice`, stores `xendit_invoice_id` and
       `invoice_url`, and returns the URL.
   - `applyInvoiceEvent(xenditInvoiceId)` re-fetches the invoice. Then, in one transaction, it:
     - locks the invoice and workspace rows;
     - on `PAID`/`SETTLED` with a matching `amount` and `currency`, marks the invoice `paid` and sets
       `plan_band`, `billing_interval` and `paid_until = period_end`. An upgrade changes only the
       band.
     - on `EXPIRED`, marks the invoice `expired`.
   - Already-applied invoices are a no-op.
4. **Server action** `apps/web/src/actions/billing-actions.ts`: `startCheckoutAction(formData)`
   calls `startCheckout` and then `redirect(invoiceUrl)`. Follow the existing action style, for
   example `invitation-actions.ts`.
5. **Webhook route** `apps/web/src/app/api/webhooks/xendit/route.ts` (`POST`, Node runtime):
   - Compare the `x-callback-token` header with `XENDIT_WEBHOOK_TOKEN` using
     `crypto.timingSafeEqual`, and return 401 on a mismatch.
   - Insert a `billing_webhook_events` row, call `applyInvoiceEvent`, and set `processed_at` or
     `error`.
   - Return 200 for duplicate or unknown invoices so Xendit stops retrying. Return 500 only on
     unexpected errors, so Xendit retries.
   - `/api/*` is already excluded from the auth proxy (`apps/web/src/proxy.ts` matcher) and is in
     `nonWorkspaceSegments` (`apps/web/src/lib/route-access.ts`), so no routing change is needed.
6. **Redirect pages.** The success and failure URLs return to
   `/{workspace}/settings?billing=success|failed#billing`. On success the page says "Pembayaran
   sedang dikonfirmasi…" and refreshes the billing section, using `router.refresh()` on a short
   interval for about 30 seconds, until the invoice shows as `paid`.

## Phase C: Billing UI (Indonesian copy, English PM terms per positioning)
- In `apps/web/src/components/settings/settings-panel.tsx`, add a `billing` entry ("Paket &
  Tagihan") to `sections` and a section that shows:
  - the current band, seats used ("12/15 orang") and "Aktif sampai 8 Des 2026", or a lapsed or
    grace banner;
  - a band and interval picker that shows the quoted amount and highlights the annual saving
    ("hemat 2 bulan");
  - a **Bayar** button for Admins only, and an invoice history list (status, amount, method, paid
    date).
- Load the data in `apps/web/src/app/(workspace)/[workspace]/settings/page.tsx` using
  `getWorkspaceBilling` and pass it down. Keep the client component free of server imports, because
  the boundaries check runs (`npm run check:boundaries`).
- In the Members section, show the seat count and an **Upgrade** link to `#billing`. The invite form
  shows the "workspace penuh" error from Phase A.

## Phase D: Renewal reminders and lapse
- Add `scripts/billing-renewals.ts`, run daily as a Render **cron job**, a new `render.yaml` service
  with the same env vars:
  - 7 days before `paid_until`: create a renewal invoice for the current or pending band and send
    its link by email through `sendEmail` (`apps/web/src/lib/server/email.ts`). Add a new
    `EmailPurpose` `billing`.
  - 1 day before: send a reminder with the same link, or a fresh one if the first expired.
  - On lapse, after the 3-day grace period: send a "paket berakhir" email explaining the soft lock.
- Make the script idempotent, keyed on (workspace, period_start, kind = renewal).

## Phase E: Public pages and legal
- Pricing doc rollout step 3: update `/harga` (now driven by `plans.ts`) and remove the "belum
  mempublikasikan paket harga" sentences from `/fitur` and `/ketentuan`.
- Add payment and refund terms to `/ketentuan`: no prorated refunds on downgrade, invoices valid
  for 24 hours, prices include or exclude PPN (to be confirmed, see open items).

## Go-live checklist (outside the code)
- Register a Xendit business account and complete verification (KYC/KYB). This is needed for live
  keys and for enabling QRIS, VA and e-wallets.
- Set the webhook URL to `https://kanbankita.my.id/api/webhooks/xendit` for the "Invoices paid"
  event, in both the test and live dashboards.
- Confirm Xendit's per-channel fees and check that the annual price covers them comfortably.
- Turn on `BILLING_ENABLED` only after one real low-value payment succeeds in production.

## Open items to confirm
- Tax: are the listed prices PPN-inclusive? Is an e-Faktur or receipt PDF needed, or is the Xendit
  invoice email enough?
- Should Xendit's "Credit Card" channel be enabled at launch? It brings a higher fee and chargeback
  risk.
- Should owners keep the manual bank-transfer path? If so, add an admin script that inserts a
  `paid` invoice row through the same `applyInvoice` logic.

## Critical files
- `packages/database/src/schema.ts`, plus a new migration in `packages/database/migrations/`
- New: `apps/web/src/lib/billing/plans.ts`, `apps/web/src/lib/server/xendit.ts`,
  `apps/web/src/lib/server/billing.ts`, `apps/web/src/actions/billing-actions.ts`,
  `apps/web/src/app/api/webhooks/xendit/route.ts`, `scripts/billing-renewals.ts`
- Modified: `apps/web/src/lib/server/invitations.ts`,
  `apps/web/src/components/settings/settings-panel.tsx`,
  `apps/web/src/app/(workspace)/[workspace]/settings/page.tsx`,
  `apps/web/src/app/(marketing)/harga/page.tsx`, `apps/web/src/lib/server/email.ts`,
  `render.yaml`, `docs/DEPLOYMENT.md`

## Verification
- **Unit tests (vitest):**
  - `plans.test.ts`: prices, the annual multiple and `bandForMembers`.
  - `billing.test.ts`: quote math (new, renewal stacking on `paid_until`, prorated upgrade,
    rejecting a band below the member count) and effective band with grace.
  - `xendit.test.ts`: the request shape and idempotency header, with a mocked `fetch`.
- **Database integration tests** (`*.integration.test.ts`, with the e2e DB from
  `npm run e2e:db`):
  - the 9th invite to a free workspace is refused, and accepting into a full workspace is refused;
  - a paid webhook extends `paid_until` and raises the limit;
  - a duplicate webhook is a no-op, and an amount mismatch is rejected;
  - an `EXPIRED` event leaves the plan unchanged;
  - after lapse plus grace, invites are blocked but no data changes.
- **Webhook route test:** a wrong token returns 401. A valid token with an unknown invoice returns
  200 and logs an event.
- **End-to-end in Xendit test mode:**
  1. Run the app locally and expose it with a tunnel (for example `cloudflared`). Point the test
     webhook at the tunnel URL.
  2. Click Bayar to reach the Xendit checkout, then use the dashboard's "Simulate payment" (or pay
     a test VA).
  3. Check that the webhook lands, the settings page shows the new band and date, and inviting
     members beyond 8 now works.
- **Playwright** (`tests/e2e`): Settings shows "Paket & Tagihan" and the seat count. A full free
  workspace shows the upgrade message. The Xendit call is stubbed at the client boundary.
- `npm run lint && npm run typecheck && npm test` all pass.
