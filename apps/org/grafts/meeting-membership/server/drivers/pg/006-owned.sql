-- Every op of this graft's on a meeting that exists judges its power
-- over that meeting's own circle, read from the meeting itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the meeting's.

-- meeting-membership:attendance:mark,
-- meeting-membership:attendance:record: the owning circle of the
-- meeting the payload's `meeting` names, as the end attendance's
-- record binds is read, by `meeting_membership.owning(id)`.
CREATE FUNCTION meeting_membership.owning_meeting(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT meeting_membership.owning(owning_meeting.payload ->> 'meeting');
END;

SELECT circle_person.register_owning(op, 'meeting_membership.owning_meeting(jsonb)', 'meeting-membership')
FROM unnest(ARRAY['meeting-membership:attendance:mark', 'meeting-membership:attendance:record']) AS op;
