-- The payslip feat's analytical contract: each month's payroll summed over
-- every payslip, and its run's days. A payslip is its member's, so no row
-- is one member's pay.
-- A month's payslips are in one currency, since `payslip.currency`
-- refuses a run whose salaries name several, so each month sums like
-- with like.
CREATE VIEW payslip.months AS
SELECT p.month, count(*)::bigint AS payslips, coalesce(sum(p.minutes), 0)::bigint AS minutes,
       coalesce(sum(cella.minor(p.gross)), 0)::bigint AS gross,
       coalesce(sum(cella.minor(p.employee)), 0)::bigint AS employee,
       coalesce(sum(cella.minor(p.employer)), 0)::bigint AS employer,
       coalesce(sum(cella.minor(p.net)), 0)::bigint AS net,
       max(r.generated) AS generated, max(r.approved) AS approved, max(r.paid) AS paid
FROM payslip.payslip p
LEFT JOIN payslip.run r ON r.month = p.month
GROUP BY p.month;
COMMENT ON VIEW payslip.months IS 'audience: shared by month';

-- Each person's pay in each month's payroll, which the port reads to
-- withhold a month too few people or one or two of them make, and no
-- report reads.
-- In the month's one currency, as `months` is.
CREATE VIEW payslip.months_contributions AS
SELECT p.month, p.member AS person, p.circle, coalesce(sum(cella.minor(p.gross)), 0)::bigint AS amount
FROM payslip.payslip p
GROUP BY p.month, p.member, p.circle;
COMMENT ON VIEW payslip.months_contributions IS 'audience: contributions to payslip.months, read by payslip';
COMMENT ON COLUMN payslip.months_contributions.person IS 'personal: whose pay it is, which only the port reads';
