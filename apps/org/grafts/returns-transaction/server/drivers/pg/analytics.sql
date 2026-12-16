-- The returns-transaction graft's analytical contract: which entry
-- posted which distribution, in the distribution's circle. The entry's
-- own circle it leaves out: the journal reads past its circle, by whose
-- its accounts are, so a contract shows no row of it.
CREATE VIEW returns_transaction.postings AS
SELECT d.entry, d.distribution, r.circle
FROM returns_transaction.distribution d
JOIN returns.distributions r ON r.id = d.distribution;
COMMENT ON VIEW returns_transaction.postings IS 'audience: scoped by circle';
