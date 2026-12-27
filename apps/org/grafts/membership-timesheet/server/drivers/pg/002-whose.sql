-- Whose time an entry is, as a guard on its log: a graft refuses a feat's
-- write by a guard on the op, which the notary runs. It reads membership's
-- published query as cella_guards, who reads the whole.

-- Its WHENs are membership-timesheet's rules, shared/models/rules.ts,
-- compiled by its driver, and its THENs their words;
-- _tests/conformance.test.ts holds them
-- equal.

-- timesheet:entry:log — whose time an entry is, as the members see it: no
-- member's who is suspended or has left. A worker logs their own while
-- employed, member or not, by employment-timesheet's own ops, which this
-- graft does not judge; Inès, invited and employed, logs hers before the
-- assembly admits her. Whether the actor may log at all is the log-time
-- power's.
CREATE FUNCTION membership_timesheet.whose(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.status IN ('suspended', 'exited') THEN 'the member is ' || coalesce(m.status::text, 'none') || ', and a member suspended or gone logs no time. Log time for a member who is active, or a worker employed.'
  END
  FROM (SELECT payload ->> 'member' AS member) p
  LEFT JOIN membership.roster m ON m.address = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('timesheet:entry:log', 'membership_timesheet.whose(jsonb)', 'membership-timesheet');

-- whose reads the member through membership's published query, and the
-- member is the one the log names, so the op binds no end there
-- (architecture/grafts.md, "Permission propagation"): a member is no end, as a
-- person is, and core's guard on the power judges log-time over the
-- entry's circle alone.
SELECT circle_person.register_unbound('timesheet:entry:log', 'member', 'membership-timesheet');
