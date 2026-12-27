-- Whose pay is, as a guard on the run that makes the payslips: a graft
-- refuses a feat's write by a guard on the op, which the notary runs. It
-- reads the feats' published queries as cella_guards, who reads the whole.

-- payslip:run:generate — every payslip of the run is a worker's employed
-- in its month, member or not, never before their hire nor after they
-- leave. The payslip feat holds the address, as text; this graft checks
-- it against the workers. A salary is written by no op: a run turns each
-- into a payslip, so a salary of no worker's is refused there, and so is
-- one in force after its worker leaves: the last salary of a worker whose
-- contract names its last day ends no later than that day.
CREATE FUNCTION employment_payslip.whose(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.why FROM (
    SELECT 1 AS k, s.member,
           'a worker''s salary in ' || s.circle || ' from ' || s."from" ||
           coalesce(' ends on ' || s.until || ', after their last day, ', ' has no end, though their last day is ') || w.until ||
           ': a salary ends when its worker leaves' AS why
    FROM (SELECT DISTINCT ON (y.member) y.member, y.circle, y.since AS "from", y.until FROM payslip.salaries y ORDER BY y.member, y.since DESC) s
    JOIN employment.staff w ON w.address = s.member
    WHERE w.until IS NOT NULL AND (s.until IS NULL OR s.until > w.until)
    UNION ALL
    SELECT 2, p.member, CASE
      WHEN NOT EXISTS (SELECT FROM employment.staff w WHERE w.address = p.member)
        THEN 'a payslip of ' || p.month || ' in ' || p.circle || ' is of no worker: a payslip is one''s'
      ELSE 'a payslip of ' || p.month || ' in ' || p.circle || ' is of a worker employed in no day of it: a payslip is a worker''s for a month they worked'
    END
    FROM payslip.slips p
    WHERE p.month = payload ->> 'month' AND NOT employment.employed_in(p.member, p.month)
  ) x
  ORDER BY x.k, x.member
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('payslip:run:generate', 'employment_payslip.whose(jsonb)', 'employment-payslip');

-- whose reads each worker through employment's published query, and the
-- workers are the members the run's payslips name, each payslip's
-- `member` in its `figures`, so the op binds no end there
-- (architecture/grafts.md, "Permission propagation"): a worker is a person's
-- standing, as a member is, and a person is no end, so core's guard on
-- the power judges prepare-payroll over the run's own circle, and
-- approve-time over the circles whose time it reads, and over no
-- worker's employment.
SELECT circle_person.register_unbound('payslip:run:generate', 'figures', 'employment-payslip');
