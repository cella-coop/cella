-- A query (architecture/package.md, "Queries in SQL"): each expense its
-- reader reads, its id, its circle, whose it is and its status, by
-- which a command loads one as its reader. It reads as its reader,
-- so one they cannot read is none, as one not there is.
CREATE VIEW expense.readable WITH (security_invoker = true) AS
SELECT e.id, e.circle, e.member, e.status FROM expense.expense e;

COMMENT ON VIEW expense.readable IS 'query: each expense its reader reads, its id, its circle, whose it is and its status';

GRANT SELECT ON expense.readable TO cella_app;
