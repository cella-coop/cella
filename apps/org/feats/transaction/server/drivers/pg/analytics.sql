-- The transaction feat's analytical contract. A line on a member's
-- capital account is theirs, and only the account-transaction graft knows
-- which accounts are held, so the journal shows here only as sums over
-- every line: each month's entries and what they moved.
CREATE VIEW transaction.months AS
SELECT to_char(e.date, 'YYYY-MM') AS month,
       count(DISTINCT e.id)::bigint AS entries,
       count(*)::bigint AS lines,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'debit'), 0)::bigint AS debit,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'credit'), 0)::bigint AS credit
FROM transaction.entry e
JOIN transaction.line l ON l.entry = e.id
GROUP BY to_char(e.date, 'YYYY-MM');
COMMENT ON VIEW transaction.months IS 'audience: shared by month';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN transaction.months.debit IS 'money: base';
COMMENT ON COLUMN transaction.months.credit IS 'money: base';
