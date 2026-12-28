-- For refunds made OUTSIDE Midtrans: virtual account / bank transfer payments (Midtrans cannot refund these) and
-- manual transfers. Refunds made in the Midtrans dashboard update the order by themselves; do not run this for them.
-- Send the money back first, then replace the placeholder. This ends the plan the order bought; no data is deleted.
-- If the customer also paid for an upgrade of this order, refund that order too: it stops counting as well.
UPDATE peregrine.orders SET status = 'refunded', refunded_at = now()
WHERE order_number = 'KK-REPLACE-ME' AND status = 'paid'
RETURNING order_number, plan, amount, status, refunded_at;
