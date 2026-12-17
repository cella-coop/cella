-- The expense-transaction graft's analytical contract: which entry posted
-- which expense, and on what event, in the expense's circle. The entry's
-- own circle it leaves out: the journal reads past its circle, by whose
-- its accounts are, so a contract shows no row of it.
CREATE VIEW expense_transaction.postings AS
SELECT p.entry, p.expense, p.event, x.circle
FROM expense_transaction.posting p
JOIN expense.expenses x ON x.id = p.expense;
COMMENT ON VIEW expense_transaction.postings IS 'audience: scoped by circle';
