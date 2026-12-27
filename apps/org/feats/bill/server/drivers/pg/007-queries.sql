-- The bill feat's published query (architecture/package.md, "Queries in SQL"):
-- each bill as the books post it, as its reader reads it, under its
-- row-level policy, which a graft joining the bill feat reads it
-- through, never its table (architecture/grafts.md, "Permission propagation").
CREATE VIEW bill.booked WITH (security_invoker = true) AS
SELECT b.id, b.category, b.net, b.vat, b.total, b.approved, b.paid, b.circle
FROM bill.bill b;

COMMENT ON VIEW bill.booked IS 'query: each bill as the books post it, its category, net, VAT and total, and the days it was approved and paid';

GRANT SELECT ON bill.booked TO cella_app, cella_guards;
