-- The journal's published queries (architecture/package.md, "Queries in SQL"):
-- each entry and each line as its reader reads them, under their
-- row-level policies, which a graft joining the transaction feat reads
-- it through, never its tables (architecture/grafts.md, "Permission
-- propagation").
CREATE VIEW transaction.entries WITH (security_invoker = true) AS
SELECT e.id, e.date, e.label, e.circle
FROM transaction.entry e;

COMMENT ON VIEW transaction.entries IS 'query: each entry of the journal, its date and label, as its reader reads it';

CREATE VIEW transaction.lines WITH (security_invoker = true) AS
SELECT l.entry, l.n, l.account, l.side, l.amount, l.circle
FROM transaction.line l;

COMMENT ON VIEW transaction.lines IS 'query: each line of the journal, its account, side and amount, as its reader reads it';

GRANT SELECT ON transaction.entries, transaction.lines TO cella_app, cella_guards;

-- Its guard queries: the whole journal, every entry and every line
-- whoever acts, as their owner reads them, for a guard that judges the
-- books past what any reader reads, as a correction's cash or the legal
-- reserve. Only cella_guards reads them.
CREATE VIEW transaction.journal_entries AS
SELECT e.id, e.date
FROM transaction.entry e;

COMMENT ON VIEW transaction.journal_entries IS 'guard query: every entry of the journal and its date';

CREATE VIEW transaction.journal_lines AS
SELECT l.entry, l.account, l.side, l.amount
FROM transaction.line l;

COMMENT ON VIEW transaction.journal_lines IS 'guard query: every line of the journal, its account, side and amount';

GRANT SELECT ON transaction.journal_entries, transaction.journal_lines TO cella_guards;
