-- Every timesheet op on an entry that exists judges its power over
-- that entry's own circle, read from the entry itself, never over
-- a circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the entry's. A
-- month's submission and approval name the circle the month is kept
-- in, which keys it, and are judged over it.

-- timesheet:entry:correct: the owning circle of the entry the payload's
-- `entry` names.
CREATE FUNCTION timesheet.owning_entry(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM timesheet.entry r WHERE r.id::text = (owning_entry.payload ->> 'entry');
END;

SELECT circle_person.register_owning('timesheet:entry:correct', 'timesheet.owning_entry(jsonb)', 'timesheet');
