-- The payslip-transaction graft's analytical contract: which entry posted
-- which month's payroll, and on what event, one row of each per month.
-- Neither end's circle shows: a run reads past its circle, to each member
-- it pays, and the journal past its own, by whose its accounts are, so a
-- contract shows no row of either; the link names no circle of its own,
-- and is shared by its month and event, as the months it sums are.
CREATE VIEW payslip_transaction.postings AS
SELECT p.entry, p.month, p.event
FROM payslip_transaction.posting p;
COMMENT ON VIEW payslip_transaction.postings IS 'audience: shared by month, event';
