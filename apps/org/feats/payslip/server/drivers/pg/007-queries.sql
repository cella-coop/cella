-- The payslip feat's published queries (architecture/package.md, "Queries in
-- SQL"): each payslip, each salary and each pay run as their reader reads
-- them, under the tables' own row-level policies, which a graft joining
-- the payslip feat reads it through, never its tables; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
-- "Permission propagation").
CREATE VIEW payslip.slips WITH (security_invoker = true) AS
SELECT p.circle, p.month, p.member, p.minutes, p.currency, p.gross, p.employee, p.employer, p.net
FROM payslip.payslip p;

COMMENT ON VIEW payslip.slips IS 'query: each payslip, its month, member and minutes, and its figures in its currency';

CREATE VIEW payslip.salaries WITH (security_invoker = true) AS
SELECT s.circle, s.member, s."from" AS since, s.until, s.currency, s.gross
FROM payslip.salary s;

COMMENT ON VIEW payslip.salaries IS 'query: each salary, its member, the day it is in force from and its last and its gross in its currency';

CREATE VIEW payslip.schedule WITH (security_invoker = true) AS
SELECT r.circle, r.month, r.generated, r.approved, r.paid
FROM payslip.run r;

COMMENT ON VIEW payslip.schedule IS 'query: each pay run by its month, and the days it was generated, approved and paid';

GRANT SELECT ON payslip.slips, payslip.salaries, payslip.schedule TO cella_app, cella_guards;

-- Each payslip's figures and each run as the books post them, which
-- payslip-transaction reads.
CREATE VIEW payslip.booked WITH (security_invoker = true) AS
SELECT p.month, p.member, p.gross, p.employee, p.employer, p.net, p.circle
FROM payslip.payslip p;

COMMENT ON VIEW payslip.booked IS 'query: each payslip''s figures by its month and member, as the books post its run';

CREATE VIEW payslip.runs WITH (security_invoker = true) AS
SELECT r.month, r.approved, r.paid, r.circle
FROM payslip.run r;

COMMENT ON VIEW payslip.runs IS 'query: each pay run by its month, and the days it was approved and paid';

GRANT SELECT ON payslip.booked, payslip.runs TO cella_app, cella_guards;
