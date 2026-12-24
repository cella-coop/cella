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

-- The tax return, by month and levy (architecture/locales.md, "Account roles"):
-- what the month's entries collected of each levy, posted to its
-- `collected` account, what they paid of it that is owed back, posted to
-- its `deductible` one, and what is owed of it, the one less the other,
-- each in cents and each levy apart, as each is returned apart: in
-- Canada the GST's or the HST's, `vat`, on the GST/HST return, and
-- Quebec's QST, `qst`, on Revenu Québec's. A return over any period sums
-- its months. It reads the journal's lines as its reader reads them.
CREATE VIEW transaction.taxes WITH (security_invoker = true) AS
SELECT to_char(e.date, 'YYYY-MM') AS month, a.levy,
       coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) FILTER (WHERE a.kind = 'collected'), 0)::bigint AS collected,
       coalesce(sum(CASE l.side WHEN 'debit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) FILTER (WHERE a.kind = 'deductible'), 0)::bigint AS deductible,
       coalesce(sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END), 0)::bigint AS owed
FROM transaction.line l
JOIN transaction.entry e ON e.id = l.entry
JOIN transaction.levies() a ON a.code = l.account
GROUP BY to_char(e.date, 'YYYY-MM'), a.levy;

COMMENT ON VIEW transaction.taxes IS 'query: the tax return by month and levy, what the journal collected of each, what it paid of it owed back, and what is owed of it, in cents, as its reader reads it';

GRANT SELECT ON transaction.taxes TO cella_app, cella_guards;
