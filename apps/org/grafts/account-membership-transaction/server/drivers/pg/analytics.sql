-- The account-membership-transaction graft's analytical contract: what the
-- members subscribed, paid in, drew and were repaid, summed over every
-- member, by month of the entry that posted it.
-- The capital is in the base: the terms price a share in it
-- (`account.terms_flaw`), and each move's entry is posted in its own
-- currency to the journal, which is held to the base, so the months sum
-- like with like. Each entry's day is read through transaction's
-- contract, its postings, never the journal's table.
CREATE VIEW account_membership_transaction.capital_months AS
WITH entries AS (SELECT DISTINCT t.entry, t.day FROM transaction.postings t)
SELECT x.month, sum(x.subscribed)::bigint AS subscribed, sum(x.paid)::bigint AS paid,
       sum(x.drawn)::bigint AS drawn, sum(x.repaid)::bigint AS repaid
FROM (
  SELECT to_char(e.day, 'YYYY-MM') AS month, cella.minor(s.amount) AS subscribed, 0 AS paid, 0 AS drawn, 0 AS repaid
  FROM account_membership_transaction.subscription s JOIN entries e ON e.entry = s.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), 0, cella.minor(p.amount), 0, 0
  FROM account_membership_transaction.paid p JOIN entries e ON e.entry = p.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), 0, 0, cella.minor(d.amount), 0
  FROM account_membership_transaction.draw d JOIN entries e ON e.entry = d.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), 0, 0, 0, cella.minor(r.amount)
  FROM account_membership_transaction.repayment r JOIN entries e ON e.entry = r.entry
) x
GROUP BY x.month;
COMMENT ON VIEW account_membership_transaction.capital_months IS 'audience: shared by month';

-- Each member's capital moves in each month, subscribed, paid in, drawn
-- and repaid each apart, which the port reads to withhold a month too few
-- members or one or two of them make on any of them, and no report reads.
CREATE VIEW account_membership_transaction.capital_months_contributions AS
WITH entries AS (SELECT DISTINCT t.entry, t.day FROM transaction.postings t)
SELECT x.month, x.person, x.circle, sum(x.subscribed)::bigint AS subscribed, sum(x.paid)::bigint AS paid,
       sum(x.drawn)::bigint AS drawn, sum(x.repaid)::bigint AS repaid
FROM (
  SELECT to_char(e.day, 'YYYY-MM') AS month, s.member AS person, s.circle, cella.minor(s.amount) AS subscribed, 0 AS paid, 0 AS drawn, 0 AS repaid
  FROM account_membership_transaction.subscription s JOIN entries e ON e.entry = s.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), p.member, p.circle, 0, cella.minor(p.amount), 0, 0
  FROM account_membership_transaction.paid p JOIN entries e ON e.entry = p.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), d.member, d.circle, 0, 0, cella.minor(d.amount), 0
  FROM account_membership_transaction.draw d JOIN entries e ON e.entry = d.entry
  UNION ALL
  SELECT to_char(e.day, 'YYYY-MM'), r.member, r.circle, 0, 0, 0, cella.minor(r.amount)
  FROM account_membership_transaction.repayment r JOIN entries e ON e.entry = r.entry
) x
GROUP BY x.month, x.person, x.circle;
COMMENT ON VIEW account_membership_transaction.capital_months_contributions IS 'audience: contributions to account_membership_transaction.capital_months, read by account; floor 5 contributors, largest 50%, two 80%; drawing on transaction.postings_contributions';
COMMENT ON COLUMN account_membership_transaction.capital_months_contributions.person IS 'personal: whose capital it is, which only the port reads';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN account_membership_transaction.capital_months.subscribed IS 'money: base';
COMMENT ON COLUMN account_membership_transaction.capital_months.paid IS 'money: base';
COMMENT ON COLUMN account_membership_transaction.capital_months.drawn IS 'money: base';
COMMENT ON COLUMN account_membership_transaction.capital_months.repaid IS 'money: base';
