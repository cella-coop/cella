-- The expense feat's published query (architecture/package.md, "Queries in
-- SQL"): each expense as the books post it, as its reader reads it,
-- under its row-level policies, which a graft joining the expense feat
-- reads it through, never its table (architecture/grafts.md, "Permission
-- propagation").
CREATE VIEW expense.booked WITH (security_invoker = true) AS
SELECT e.id, e.category, e.net, e.vat, expense.total(e) AS total, e.decided, e.reimbursed, e.circle
FROM expense.expense e;

COMMENT ON VIEW expense.booked IS 'query: each expense as the books post it, its category, net, VAT and total in cents, and the days it was decided and reimbursed';

GRANT SELECT ON expense.booked TO cella_app, cella_guards;
