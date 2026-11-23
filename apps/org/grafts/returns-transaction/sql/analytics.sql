-- The returns-transaction graft's analytical contract: which entry
-- posted which distribution.
CREATE VIEW returns_transaction.postings AS
SELECT d.entry, d.distribution, d.circle
FROM returns_transaction.distribution d;
COMMENT ON VIEW returns_transaction.postings IS 'audience: scoped by circle';
