-- Whose record each of timesheet's ops on a member's time concerns, read
-- from its payload alone, so core's guard on its power
-- (`circle_person.empowered`) covers a write by a mandate scoped holder
-- only where that member is the actor. A correction names only its
-- entry, so it registers its record as its actor's own: its guard reads
-- the entry's member.

-- timesheet:entry:log and timesheet:period:submit concern the member the
-- payload names.
CREATE FUNCTION timesheet.whose(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'member';
SELECT circle.lets_own('timesheet:entry:log', 'timesheet.whose(jsonb)', 'timesheet');
SELECT circle.lets_own('timesheet:period:submit', 'timesheet.whose(jsonb)', 'timesheet');

-- timesheet:entry:correct names only its entry, which timesheet's guard
-- holds to its worker, so it registers its record as its actor's own
-- (`circle.lets_actor_own`), as tools/whose.mjs lists it.
SELECT circle.lets_actor_own('timesheet:entry:correct', 'timesheet');
