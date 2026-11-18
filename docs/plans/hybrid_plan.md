# Hybrid plan: trial + smaller free tier + entry plan

**Status:** parked. Do not implement until the Midtrans business review is finished. The rate card (`apps/web/src/lib/billing/plans.ts`) must not change before then.
**Written:** 2026-11-13.

## Why

- Today Gratis covers 1–8 members forever, and Tim starts at 9 members for Rp 299.000. Most small teams never pay.
- Trello, ClickUp and Jira all have a free tier of about 10 users (from memory, verify before quoting). Our 8 is parity, not an advantage.
- Cicle (cicle.app) charges Rp 21.780/user/month with a 5-user minimum (5 users = Rp 108.900) and a 7-day no-card trial. Small Indonesian teams do pay for this.
- With the current model, estimated free → paid conversion is 1–3%, which makes Meta ads ROI thin (see "Measuring" below).

## Proposed model

1. **Trial.** Every new billing account gets a 14-day full-feature trial of the Tim plan, no card. Extend to 30 days once the account has invited 3 or more people (activation-based extension, once).
2. **Smaller Gratis.** After the trial, the account drops to Gratis: up to 5 members, 1 workspace, 1 GB. It is never locked.
3. **Entry plan** for up to 8 members, about Rp 99.000–149.000/month (price to decide). Fills the cliff between Rp 0 and Rp 299.000.
4. Tim, Tumbuh, Skala and 50+ stay as they are today.

Existing accounts are **grandfathered** on Gratis up to 8 members. Only accounts created after the launch date get the new rules.

## Open decisions (decide before building)

- Entry plan price and name (Rp 99k vs 149k; compare Cicle's Rp 108.900 for 5 users).
- Gratis member cap: 3 or 5.
- Whether to gate by features (timeline, RFS date, notifications) in addition to seats. Check which are worth selling.
- Trial plan: Tim (9–15 members) or a higher plan.
- Whether the trial is per billing account (recommended, matches multi-workspace billing) or per workspace.
- Mobile apps: Cicle lists iOS/Android. Confirm what we offer before comparing on the pricing page.

## Implementation notes (from the current code)

- Plan is **derived from paid orders**, not stored (`apps/web/src/lib/billing/subscription.ts`: `buildSegments`, `currentSubscription`). Keep that principle: do not write a "plan" column.
- Add `trial_ends_at timestamptz` (and `trial_extended boolean`) to `billing_accounts` (table created in migration `0027_billing_accounts.sql`). Set `trial_ends_at` when the account is created.
- Effective plan = the paid subscription if one exists, else the trial plan while `now < trial_ends_at`, else Gratis. Put this in one function next to `currentSubscription` and unit-test it (see `subscription.test.ts`).
- The downgrade after the trial reuses the existing over-quota behaviour: workspaces beyond the quota become read-only (decided 2026-11-09, see `docs/plans/langganan_multi_workspaces_plan.md`). Members beyond the Gratis cap need a rule: read-only, or the owner chooses who stays.
- Add `plans.ts` entries for the entry plan only after Midtrans approves the rate card. `/harga`, `/pesan` and order creation read from it, so one change updates all three.
- UI: trial countdown banner in `workspace-billing.tsx`, reminder emails at day 7, day 12, day 14 (or 29/30), and `/harga` copy explaining the trial and what happens after it.
- Annual billing (10 months for 12) stays. Push it at trial end, since it gives upfront cash.
- Tests: extend `plans.test.ts`, `subscription.test.ts`, `billing-account.integration.test.ts` and `tests/e2e/workspace/billing.spec.ts`.

## Rollout

1. Wait for the Midtrans review to finish and the rate card to be approved.
2. Ship with the launch date as the cutoff: older accounts keep the 8-member Gratis.
3. Do not change the offer in the middle of a Meta ads test. Launch ads on the new offer.
4. Review after 60–90 days using the numbers below.

## Measuring

| Metric | Old model (assumed) | Hybrid target |
|---|---|---|
| Signup → paid | 1–3% | 5–15% of trial users who invite a teammate (rule of thumb, unmeasured) |
| Activation (project created + member invited within 7 days) | 25–40% | same or higher |
| CAC | about Rp 1,4 juta (base case) | under Rp 700k |
| LTV : CAC | about 1.6 | 3 or more |

Also track: trial → paid, trial → downgraded-to-Gratis, paid churn, and signups per ad rupiah. Signup volume will fall, so judge on cost per paying customer, not cost per signup.

**Roll back or adjust if:** signups drop by more than half and paid customers do not rise, or the trial → paid rate stays below 3% after 90 days.

## Assumptions to re-check

- Competitor prices other than Cicle's are from memory and need verification.
- Customer lifetime (8 months) and margin (85%) are guesses until there is real retention data.
