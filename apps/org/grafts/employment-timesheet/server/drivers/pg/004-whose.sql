-- Whose time an entry is, as a guard on its log: a graft refuses a feat's
-- write by a guard on the op, which the notary runs. It reads employment's
-- published query as cella_guards, who reads the whole.

-- Its guard's WHENs are employment-timesheet's rules,
-- shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal.

-- timesheet:entry:log — whose time an entry is, where it is a worker's:
-- theirs on a day of their employment, never before their hire nor after
-- they leave, as `employment.employed` reads the worker's one row. An
-- entry of no worker's, a member's who is not employed, is
-- membership-timesheet's to judge: no worker, no start, and the WHEN is
-- unknown, as it is for an entry that names no day.
CREATE FUNCTION employment_timesheet.whose(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN w.start > p.day OR w.until IS NOT NULL AND w.until < p.day
      THEN 'the worker is not employed on ' || coalesce(p.day::text, 'none') || '. Log a day of your employment.'
  END
  FROM (SELECT payload ->> 'member' AS member, (payload ->> 'day')::date AS day) p
  LEFT JOIN employment.staff w ON w.address = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('timesheet:entry:log', 'employment_timesheet.whose(jsonb)', 'employment-timesheet');

-- whose reads the worker through employment's published query, and the
-- worker is the member the log names, so the op binds no end there
-- (architecture/grafts.md, "Permission propagation"): a worker is a person's
-- standing, as a member is, and a person is no end, so core's guard on
-- the power judges log-time over the entry's circle alone.
SELECT circle_person.register_unbound('timesheet:entry:log', 'member', 'employment-timesheet');
