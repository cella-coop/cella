-- The bill feat's published queries (architecture/package.md, "Queries in SQL"):
-- each bill as the books post it, and its tax by levy, as its reader
-- reads them, under their row-level policies, which a graft joining the bill feat reads it
-- through, never its table (architecture/grafts.md, "Permission propagation").
CREATE VIEW bill.booked WITH (security_invoker = true) AS
SELECT b.id, b.category, b.net, b.vat, b.total, b.approved, b.paid, b.circle
FROM bill.bill b;

COMMENT ON VIEW bill.booked IS 'query: each bill as the books post it, its category, net, VAT and total, and the days it was approved and paid';

-- Each bill's tax by levy, in cents: its VAT, `vat`, and each levy
-- stacked on it, as the books post each to its own account, or with the
-- charge where no credit recovers it, and each return reads it apart.
CREATE VIEW bill.levied WITH (security_invoker = true) AS
SELECT b.id, t.levy, sum(t.tax)::bigint AS cents, b.circle
FROM bill.bill b
JOIN bill.taxed t ON t.bill = b.id
GROUP BY b.id, t.levy, b.circle;

COMMENT ON VIEW bill.levied IS 'query: each bill''s tax by levy, its VAT and each levy stacked on it, in cents';

GRANT SELECT ON bill.booked, bill.levied TO cella_app, cella_guards;
