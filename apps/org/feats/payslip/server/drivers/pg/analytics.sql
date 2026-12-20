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
       max(r.generated) AS generated, max(r.approved) AS approved, max(r.paid) AS paid, p.currency::text AS currency
FROM payslip.payslip p
LEFT JOIN payslip.run r ON r.month = p.month
GROUP BY p.month, p.currency::text;
COMMENT ON VIEW payslip.months IS 'audience: shared by month, currency';
COMMENT ON COLUMN payslip.months.gross IS 'money: currency';
COMMENT ON COLUMN payslip.months.employee IS 'money: currency';
COMMENT ON COLUMN payslip.months.employer IS 'money: currency';
COMMENT ON COLUMN payslip.months.net IS 'money: currency';

-- Each person's pay in each month's payroll, each measure `months` sums,
-- which the port reads to withhold a month too few people or one or two
-- of them make on any of them, and no report reads.
-- In the month's one currency, as `months` is.
CREATE VIEW payslip.months_contributions AS
SELECT p.month, p.currency::text AS currency, p.member AS person, p.circle,
       coalesce(sum(p.minutes), 0)::bigint AS minutes,
       coalesce(sum(cella.minor(p.gross)), 0)::bigint AS gross,
       coalesce(sum(cella.minor(p.employee)), 0)::bigint AS employee,
       coalesce(sum(cella.minor(p.employer)), 0)::bigint AS employer,
       coalesce(sum(cella.minor(p.net)), 0)::bigint AS net
FROM payslip.payslip p
GROUP BY p.month, p.currency::text, p.member, p.circle;
COMMENT ON VIEW payslip.months_contributions IS 'audience: contributions to payslip.months, read by payslip; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN payslip.months_contributions.person IS 'personal: whose pay it is, which only the port reads';
