-- The account-transaction graft's analytical contract: the journal by
-- account and day, what every statement and the trial balance sum. It
-- sums what each entry posted to each account, transaction's postings,
-- and a member's capital account into its parent's code, by account's
-- held accounts, so no row is one member's; it reads the feats only
-- through their contracts.
CREATE VIEW account_transaction.movements AS
SELECT coalesce(h.parent, p.account) AS code,
       p.day,
       to_char(p.day, 'YYYY-MM') AS month,
       coalesce(sum(p.debit), 0)::bigint AS debit,
       coalesce(sum(p.credit), 0)::bigint AS credit
FROM transaction.postings p
LEFT JOIN account.held h ON p.account = ANY (h.accounts)
GROUP BY coalesce(h.parent, p.account), p.day;
COMMENT ON VIEW account_transaction.movements IS 'audience: shared by code, day';

COMMENT ON COLUMN account_transaction.movements.code IS 'not personal: a held account is summed into its parent''s code';

-- Amounts held to the coop's base until foreign exchange is built, which
-- a report may sum with no currency beside them.
COMMENT ON COLUMN account_transaction.movements.debit IS 'money: base';
COMMENT ON COLUMN account_transaction.movements.credit IS 'money: base';
