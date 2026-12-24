-- The bill feat's analytical contract: each supplier's bill with its
-- figures and lifecycle, and its tax by levy and rate. A contract reads tables,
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
SELECT t.bill, t.rate, t.base, t.tax, b.circle, b.currency::text AS currency, t.levy
FROM bill.bill b
CROSS JOIN LATERAL (
  SELECT x.bill, x.levy, bill.percent(x.rate) AS rate, sum(cella.minor(x.amount))::bigint AS base,
         sum(cella.line_vat(cella.minor(x.amount), x.rate))::bigint AS tax
  FROM (
    SELECT l.bill, 'vat' AS levy, l.vat_rate AS rate, l.amount FROM bill.line l WHERE l.bill = b.id
    UNION ALL
    SELECT s.bill, s.levy, s.rate, l.amount FROM bill.stacked s JOIN bill.line l ON l.bill = s.bill AND l.n = s.n WHERE s.bill = b.id
  ) x
  GROUP BY x.bill, x.levy, x.rate
) t;
COMMENT ON VIEW bill.taxes IS 'audience: scoped by circle';
COMMENT ON COLUMN bill.taxes.base IS 'money: currency';
COMMENT ON COLUMN bill.taxes.tax IS 'money: currency';
