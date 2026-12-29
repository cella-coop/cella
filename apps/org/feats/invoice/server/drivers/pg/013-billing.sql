-- The invoice feat's published query (architecture/package.md, "Queries in
-- SQL"): each invoice as it was issued, as its reader reads it, under its
-- row-level policies, which a graft joining the invoice feat reads it
-- through, never its table; a guard, run as cella_guards, reads the whole
-- through it (architecture/grafts.md, "Permission propagation").
CREATE VIEW invoice.billing WITH (security_invoker = true) AS
SELECT i.id, i.circle, i.label, i.issued, i.currency, i.net, i.voided
FROM invoice.invoice i;

COMMENT ON VIEW invoice.billing IS 'query: each invoice, its label, the day it was issued, its currency and net, and the day it was voided';

GRANT SELECT ON invoice.billing TO cella_app, cella_guards;
