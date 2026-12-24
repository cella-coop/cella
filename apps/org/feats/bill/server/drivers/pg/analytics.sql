-- The bill feat's analytical contract: each supplier's bill with its
-- figures and lifecycle, and its VAT by rate. A contract reads tables,
-- never `bill.taxed`, which reads as its reader: the VAT is summed here
-- as there.
CREATE VIEW bill.bills AS
SELECT b.id, b.supplier, b.reference, b.issued, b.due, b.category,
       cella.minor(b.net) AS net, cella.minor(b.vat) AS vat, cella.minor(b.total) AS total,
       b.status, b.recorded, b.approved, b.paid, b.circle, b.currency::text AS currency
FROM bill.bill b;
COMMENT ON VIEW bill.bills IS 'audience: scoped by circle';
COMMENT ON COLUMN bill.bills.net IS 'money: currency';
COMMENT ON COLUMN bill.bills.vat IS 'money: currency';
COMMENT ON COLUMN bill.bills.total IS 'money: currency';

CREATE VIEW bill.taxes AS
SELECT t.bill, t.rate, t.base, t.tax, b.circle, b.currency::text AS currency
FROM bill.bill b
CROSS JOIN LATERAL (
  SELECT l.bill, bill.percent(l.vat_rate) AS rate, sum(cella.minor(l.amount))::bigint AS base,
         sum(cella.line_vat(cella.minor(l.amount), l.vat_rate))::bigint AS tax
  FROM bill.line l
  WHERE l.bill = b.id
  GROUP BY l.bill, l.vat_rate
) t;
COMMENT ON VIEW bill.taxes IS 'audience: scoped by circle';
COMMENT ON COLUMN bill.taxes.base IS 'money: currency';
COMMENT ON COLUMN bill.taxes.tax IS 'money: currency';
