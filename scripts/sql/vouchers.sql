-- Voucher management. Run ONE statement at a time in the production SQL editor (Neon/Render).
-- Codes: capitals, digits and dashes, 3-32 characters. Buyers may type them in any case.
-- Every voucher works once per billing account, never for upgrades, and never brings the total below Rp 10.000.

-- CREATE a percentage voucher (1-99): 20% off any plan, first 100 orders, until 31 January 2027 WIB.
INSERT INTO peregrine.vouchers (code, note, percent_off, max_uses, expires_at)
VALUES ('LAUNCH20', 'Launch promo', 20, 100, '2027-01-31 23:59:59+07')
RETURNING code, percent_off, max_uses, expires_at;

-- CREATE a fixed-amount voucher: Rp 100.000 off annual Tim or Tumbuh, no use limit, no end date.
-- Plans: tim, tumbuh, skala, 50-plus. Periods: bulanan, tahunan. Leave a column out to allow all.
INSERT INTO peregrine.vouchers (code, note, amount_off, plans, billing_periods)
VALUES ('TAHUNAN100', 'Annual promo', 100000, ARRAY['tim','tumbuh'], ARRAY['tahunan'])
RETURNING code, amount_off, plans, billing_periods;

-- USAGE: how often each voucher was used, and what it cost and earned.
SELECT v.code, v.note, v.active, v.expires_at, v.max_uses,
  count(o.id) FILTER (WHERE o.status IN ('paid', 'refunded')) AS used,
  count(o.id) FILTER (WHERE o.status = 'pending' AND o.expires_at > now()) AS waiting_for_payment,
  coalesce(sum(o.discount_amount) FILTER (WHERE o.status = 'paid'), 0) AS discount_given,
  coalesce(sum(o.amount) FILTER (WHERE o.status = 'paid'), 0) AS revenue
FROM peregrine.vouchers v LEFT JOIN peregrine.orders o ON o.voucher_id = v.id
GROUP BY v.id ORDER BY v.created_at DESC;

-- STOP a voucher. Orders already created with it keep their price. Do not delete vouchers that were used.
UPDATE peregrine.vouchers SET active = false WHERE code = 'LAUNCH20' RETURNING code, active;
