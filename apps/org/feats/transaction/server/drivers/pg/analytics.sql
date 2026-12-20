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

-- What each entry posted to each account, on its day: the grain the
-- grafts that know whose an account is sum into their own contracts, a
-- member's capital account into its parent's code, as account-transaction
-- sums the journal by day. A line on a member's capital account is
-- theirs, whether or not it names them, and only a graft knows which
-- accounts are held, so the view is counted by every line: a cell reads
-- only to whoever keeps the books, to the member whose own lines it all
-- is, or where open books shares it.
CREATE VIEW transaction.postings AS
SELECT l.entry, e.date AS day, l.account,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'debit'), 0)::bigint AS debit,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'credit'), 0)::bigint AS credit
FROM transaction.line l
JOIN transaction.entry e ON e.id = l.entry
GROUP BY l.entry, e.date, l.account;
COMMENT ON VIEW transaction.postings IS 'audience: shared by entry, day, account';
COMMENT ON COLUMN transaction.postings.account IS 'not personal: an account''s code; every line on it is counted by its contributions';

-- Each line in each entry's posting to each account, by its person, or
-- by no one where it names none, which the port reads to withhold a cell
-- from a reader whose powers over the journal do not cover its lines'
-- circles, unless every line in it is their own figure or open books
-- shares it, and no report reads. A line naming no one counts as no
-- one's, so a held account's line its writer left unnamed is withheld
-- as a named one is.
CREATE VIEW transaction.postings_contributions AS
SELECT l.entry, e.date AS day, l.account, l.person, l.circle,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'debit'), 0)::bigint AS debit,
       coalesce(sum(cella.minor(l.amount)) FILTER (WHERE l.side = 'credit'), 0)::bigint AS credit
FROM transaction.line l
JOIN transaction.entry e ON e.id = l.entry
GROUP BY l.entry, e.date, l.account, l.person, l.circle;
COMMENT ON VIEW transaction.postings_contributions IS 'audience: contributions to transaction.postings, read by transaction; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN transaction.postings_contributions.account IS 'not personal: an account''s code, as the posting it counts shows it';
COMMENT ON COLUMN transaction.postings_contributions.person IS 'personal: whose own figure the lines are, null where they name no one, which only the port reads';

-- Held to the base, as the months are.
COMMENT ON COLUMN transaction.postings.debit IS 'money: base';
COMMENT ON COLUMN transaction.postings.credit IS 'money: base';
