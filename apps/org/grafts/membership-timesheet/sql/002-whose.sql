-- Whose time an entry is, as a guard on its log rather than a trigger on
-- the timesheet feat's table: a graft refuses a feat's write by a guard on
-- the op, which the notary runs.
DROP TRIGGER whose ON timesheet.entry;
DROP FUNCTION membership_timesheet.whose();

-- Its WHENs are membership-timesheet's rules, ts/shared/models/rules.ts,
-- compiled by its driver; ts/_tests/conformance.test.ts holds them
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
    WHEN m.status IN ('suspended', 'exited') THEN 'the member is ' || m.status || ': a member suspended or gone logs no time'
  END
  FROM (SELECT payload ->> 'member' AS member) p
  LEFT JOIN membership.member m ON m.address = p.member;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('timesheet:entry:log', 'membership_timesheet.whose(jsonb)', 'membership-timesheet');
