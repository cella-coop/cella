-- The bill-transaction graft's analytical contract: which entry posted
-- which bill, and on what event, in the bill's circle. The entry's own
-- circle it leaves out: the journal reads past its circle, by whose its
-- accounts are, so a contract shows no row of it.
CREATE VIEW bill_transaction.postings AS
SELECT p.entry, p.bill, p.event, b.circle
FROM bill_transaction.posting p
JOIN bill.bills b ON b.id = p.bill;
COMMENT ON VIEW bill_transaction.postings IS 'audience: scoped by circle';
