CREATE SCHEMA employment_payslip;

-- Each payslip with its worker's name and job.
CREATE VIEW employment_payslip.slip AS
SELECT p.month, p.member, wp.name, w.job
FROM payslip.slips p
JOIN (employment.staff w JOIN person.person wp ON wp.address = w.address) ON w.address = p.member;

GRANT USAGE ON SCHEMA employment_payslip TO cella_app, cella_guards;
GRANT SELECT ON employment_payslip.slip TO cella_app, cella_guards;
