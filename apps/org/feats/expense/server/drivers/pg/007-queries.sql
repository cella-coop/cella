-- The expense feat's published queries (architecture/package.md, "Queries in
-- SQL"): each expense as the books post it, and its tax by levy, as its
-- reader reads them, under its row-level policies, which a graft joining
-- the expense feat reads it through, never its table (architecture/grafts.md,
-- "Permission propagation").
CREATE VIEW expense.booked WITH (security_invoker = true) AS
SELECT e.id, e.category, e.net, e.vat, expense.total(e) AS total, e.decided, e.reimbursed, e.circle
FROM expense.expense e;

COMMENT ON VIEW expense.booked IS 'query: each expense as the books post it, its category, net, VAT and total in cents, and the days it was decided and reimbursed';

-- Each expense's tax by levy, in cents: its VAT, `vat`, and each levy
-- stacked on it, as the books post each to its own account, or with the
-- charge where no credit recovers it, and each return reads it apart.
CREATE VIEW expense.levied WITH (security_invoker = true) AS
SELECT e.id, 'vat' AS levy, cella.minor(e.vat) AS cents, e.circle
FROM expense.expense e
WHERE e.vat IS NOT NULL
UNION ALL
SELECT e.id, l ->> 'levy', (l ->> 'cents')::bigint, e.circle
FROM expense.expense e
CROSS JOIN LATERAL jsonb_array_elements(coalesce(e.levies, '[]')) l;

COMMENT ON VIEW expense.levied IS 'query: each expense''s tax by levy, its VAT and each levy stacked on it, in cents';

GRANT SELECT ON expense.booked, expense.levied TO cella_app, cella_guards;
