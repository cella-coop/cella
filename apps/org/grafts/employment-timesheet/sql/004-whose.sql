-- Whose time an entry is, as a guard on its log rather than a trigger on
-- the timesheet feat's table: a graft refuses a feat's write by a guard on
-- the op, which the notary runs.
DROP TRIGGER worker ON timesheet.entry;
DROP FUNCTION employment_timesheet.whose();

-- Its guard's WHENs are employment-timesheet's rules,
-- ts/shared/models/rules.ts, compiled by its driver;
-- ts/_tests/conformance.test.ts holds them equal.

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
      THEN 'the member is not employed on ' || p.day::text || ': a worker logs time while employed'
  END
  FROM (SELECT payload ->> 'member' AS member, (payload ->> 'day')::date AS day) p
  LEFT JOIN employment.worker w ON w.address = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('timesheet:entry:log', 'employment_timesheet.whose(jsonb)', 'employment-timesheet');
