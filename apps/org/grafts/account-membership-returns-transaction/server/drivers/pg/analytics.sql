-- The account-membership-returns-transaction graft's analytical
-- contract: what each distribution credited to the members' capital,
-- summed over every member, and what its entry and the credits that
-- follow it posted, account by account.
-- A distribution's credits are in its currency, which its entry is
-- posted in and the journal holds to the base, so each sums like with
-- like.
CREATE VIEW account_membership_returns_transaction.credits AS
SELECT c.distribution, count(*)::bigint AS members, coalesce(sum(c.shares), 0)::bigint AS shares,
       coalesce(sum(cella.minor(c.amount)), 0)::bigint AS amount, max(c.until) AS until, c.currency::text AS currency
FROM account_membership_returns_transaction.credit c
GROUP BY c.distribution, c.currency::text;
COMMENT ON VIEW account_membership_returns_transaction.credits IS 'audience: shared by distribution, currency';
COMMENT ON COLUMN account_membership_returns_transaction.credits.amount IS 'money: currency';

-- What each distribution's entry and the credits that follow it posted,
-- by account: a member's capital account is summed into its parent's
-- code, so no row is one member's: it sums transaction's postings, each
-- held account into its parent by account's held accounts, and reads
-- neither feat's tables.
CREATE VIEW account_membership_returns_transaction.posted AS
SELECT x.distribution, coalesce(h.parent, p.account) AS code,
       coalesce(sum(p.debit), 0)::bigint AS debit,
       coalesce(sum(p.credit), 0)::bigint AS credit
FROM (
  SELECT d.distribution, d.entry FROM returns_transaction.distribution d
  UNION ALL
  SELECT c.distribution, c.entry FROM account_membership_returns_transaction.credit c
) x
JOIN transaction.postings p ON p.entry = x.entry
LEFT JOIN account.held h ON p.account = ANY (h.accounts)
GROUP BY x.distribution, coalesce(h.parent, p.account);
COMMENT ON VIEW account_membership_returns_transaction.posted IS 'audience: shared by distribution, code';

COMMENT ON COLUMN account_membership_returns_transaction.posted.code IS 'not personal: a held account is summed into its parent''s code';

-- Each member's credit from each distribution, its shares and its amount,
-- which the port reads to withhold one too few members or one or two of
-- them take on either, and no report reads.
CREATE VIEW account_membership_returns_transaction.credits_contributions AS
SELECT c.distribution, c.currency::text AS currency, c.member AS person, c.circle,
       coalesce(sum(c.shares), 0)::bigint AS shares,
       coalesce(sum(cella.minor(c.amount)), 0)::bigint AS amount
FROM account_membership_returns_transaction.credit c
GROUP BY c.distribution, c.currency::text, c.member, c.circle;
COMMENT ON VIEW account_membership_returns_transaction.credits_contributions IS 'audience: contributions to account_membership_returns_transaction.credits, read by account; floor 5 contributors, largest 50%, two 80%; drawing on returns.parts_contributions';
COMMENT ON COLUMN account_membership_returns_transaction.credits_contributions.person IS 'personal: whose capital it is, which only the port reads';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN account_membership_returns_transaction.posted.debit IS 'money: base';
COMMENT ON COLUMN account_membership_returns_transaction.posted.credit IS 'money: base';
