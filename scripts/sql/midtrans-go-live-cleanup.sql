-- One-time cleanup when Midtrans switches from sandbox to production keys.
-- Run in the Neon/Render SQL editor on the production database, one step at a time, AFTER the deploy with
-- production keys is live and BEFORE the first real payment. Take a backup or Neon branch first.

-- STEP 1 (read-only): every order Midtrans marked paid so far. If the site only ever used sandbox keys, all of
-- these were paid with test money and still grant a paid plan.
SELECT o.order_number, o.plan, o.billing_period, o.kind, o.amount, o.paid_at, o.payment_reference, w.name AS workspace
FROM peregrine.orders o LEFT JOIN peregrine.workspaces w ON w.id = o.workspace_id
WHERE o.status = 'paid' AND o.payment_provider = 'midtrans'
ORDER BY o.paid_at;

-- STEP 2: drop sandbox popup tokens. Safe to repeat: the next "Bayar sekarang" opens a fresh payment.
UPDATE peregrine.orders SET snap_token = NULL, snap_token_expires_at = NULL
WHERE status = 'pending' AND snap_token IS NOT NULL
RETURNING order_number;

-- STEP 3: cancel the sandbox-paid orders you confirmed in step 1. Replace the placeholder with their order numbers.
-- This ends those plans at once: an account with no other paid order returns to Gratis, and its workspaces over
-- the Gratis quota become read-only (no data is deleted).
UPDATE peregrine.orders SET status = 'cancelled', snap_token = NULL, snap_token_expires_at = NULL
WHERE status = 'paid' AND payment_provider = 'midtrans'
  AND order_number IN ('KK-REPLACE-ME')
RETURNING order_number, plan, status;
