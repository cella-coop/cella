-- The expense feat's published query (architecture/package.md, "Queries in
-- SQL"): each expense as its claimant files it and as it was decided, as
-- its reader reads it, under its row-level policies, which a graft
-- joining the expense feat reads it through, never its table; a guard,
-- run as cella_guards, reads the whole through it (architecture/grafts.md,
-- "Permission propagation").
CREATE VIEW expense.claims WITH (security_invoker = true) AS
SELECT e.id, e.circle, e.member, e.day, e.label, e.currency, expense.total(e) AS total, e.status, e.decider, e.decided, e.submitted
FROM expense.expense e;

COMMENT ON VIEW expense.claims IS 'query: each expense, whose claim it is, its day, label and currency, its total in minor units, where it stands, who decided it and on what day, and the day it was submitted';

GRANT SELECT ON expense.claims TO cella_app, cella_guards;
