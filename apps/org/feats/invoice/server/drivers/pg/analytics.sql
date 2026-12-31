-- The invoice feat's analytical contract: each invoice with its figures
-- and standing, its VAT by rate, and its payments. Whom it is billed to is
-- contact-invoice's. A contract reads tables, never `invoice.standing` or
-- `invoice.taxed`, which read as their reader: the standing and the VAT
-- are read here as there.
CREATE VIEW invoice.invoices AS
SELECT i.id, i.series, i.number, i.issued, i.due, cella.minor(i.net) AS net, cella.minor(i.vat) AS vat,
       cella.minor(i.total) AS total, i.sent, i.voided, p.paid,
       CASE WHEN i.voided IS NOT NULL THEN 0
            ELSE greatest(cella.minor(i.total) - p.paid, 0) END AS owed,
       CASE WHEN i.voided IS NOT NULL THEN p.paid
            ELSE greatest(p.paid - cella.minor(i.total), 0) END AS credit,
       CASE WHEN i.voided IS NOT NULL THEN 'voided'
            WHEN p.paid = 0 THEN 'unpaid'
            WHEN p.paid < cella.minor(i.total) THEN 'partial'
            WHEN p.paid = cella.minor(i.total) THEN 'paid'
            ELSE 'overpaid' END AS state,
       i.circle, i.currency::text AS currency
FROM invoice.invoice i
CROSS JOIN LATERAL (
  SELECT coalesce(sum(cella.minor(x.amount)), 0)::bigint AS paid FROM invoice.payment x WHERE x.invoice = i.id
) p;
COMMENT ON VIEW invoice.invoices IS 'audience: scoped by circle';
COMMENT ON COLUMN invoice.invoices.net IS 'money: currency';
COMMENT ON COLUMN invoice.invoices.vat IS 'money: currency';
COMMENT ON COLUMN invoice.invoices.total IS 'money: currency';
COMMENT ON COLUMN invoice.invoices.paid IS 'money: currency';
COMMENT ON COLUMN invoice.invoices.owed IS 'money: currency';
COMMENT ON COLUMN invoice.invoices.credit IS 'money: currency';

-- Each invoice's tax by levy and rate: its VAT, `vat`, at each line's own
-- rate, and each levy stacked on it at its own.
CREATE VIEW invoice.taxes AS
SELECT t.invoice, t.rate, t.base, t.tax, i.circle, i.currency::text AS currency, t.levy
FROM invoice.invoice i
CROSS JOIN LATERAL (
  SELECT x.invoice, x.levy, invoice.percent(x.rate) AS rate, sum(cella.minor(x.amount))::bigint AS base,
         sum(cella.line_vat(cella.minor(x.amount), x.rate))::bigint AS tax
  FROM (
    SELECT l.invoice, 'vat' AS levy, l.vat_rate AS rate, l.amount FROM invoice.line l WHERE l.invoice = i.id
    UNION ALL
    SELECT s.invoice, s.levy, s.rate, l.amount FROM invoice.stacked s JOIN invoice.line l ON l.invoice = s.invoice AND l.n = s.n WHERE s.invoice = i.id
  ) x
  GROUP BY x.invoice, x.levy, x.rate
) t;
COMMENT ON VIEW invoice.taxes IS 'audience: scoped by circle';
COMMENT ON COLUMN invoice.taxes.base IS 'money: currency';
COMMENT ON COLUMN invoice.taxes.tax IS 'money: currency';

CREATE VIEW invoice.payments AS
SELECT p.id, p.invoice, p.at, cella.minor(p.amount) AS amount, p.method, p.circle, i.currency::text AS currency
FROM invoice.payment p
JOIN invoice.invoice i ON i.id = p.invoice;
COMMENT ON VIEW invoice.payments IS 'audience: scoped by circle';
COMMENT ON COLUMN invoice.payments.amount IS 'money: currency';
