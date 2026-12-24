-- The invoice feat's published queries (architecture/package.md, "Queries in
-- SQL"): each invoice and each payment as the books post them, as their
-- reader reads them, under their row-level policies, which a graft
-- joining the invoice feat reads it through, never its tables
-- (architecture/grafts.md, "Permission propagation").
CREATE VIEW invoice.booked WITH (security_invoker = true) AS
SELECT i.id, i.net, i.vat, i.total, i.issued, i.voided, i.circle
FROM invoice.invoice i;

COMMENT ON VIEW invoice.booked IS 'query: each invoice as the books post it, its net, VAT and total, and the days it was issued and voided';

CREATE VIEW invoice.received WITH (security_invoker = true) AS
SELECT p.id, p.invoice, p.amount, p.circle
FROM invoice.payment p;

COMMENT ON VIEW invoice.received IS 'query: each payment received against an invoice, and its amount';

CREATE VIEW invoice.numbering WITH (security_invoker = true) AS
SELECT s.name, s.next, s.until, s.circle
FROM invoice.series s;

COMMENT ON VIEW invoice.numbering IS 'query: each numbering series, the next number it spends and the last its right covers, if it ends';

-- Each invoice's tax by levy, in cents: its VAT, `vat`, and each levy
-- stacked on it, as the books post each to its own account and each
-- return reads it apart.
CREATE VIEW invoice.levied WITH (security_invoker = true) AS
SELECT i.id, t.levy, sum(t.tax)::bigint AS cents, i.circle
FROM invoice.invoice i
JOIN invoice.taxed t ON t.invoice = i.id
GROUP BY i.id, t.levy, i.circle;

COMMENT ON VIEW invoice.levied IS 'query: each invoice''s tax by levy, its VAT and each levy stacked on it, in cents';

GRANT SELECT ON invoice.booked, invoice.received, invoice.numbering, invoice.levied TO cella_app, cella_guards;
