-- Every meeting op on a meeting that exists judges its power
-- over that meeting's own circle, read from the meeting
-- itself by `meeting.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the meeting's.
SELECT circle_person.register_owning(op, 'meeting.owning(jsonb)', 'meeting')
FROM unnest(ARRAY['meeting:meeting:cancel', 'meeting:meeting:hold', 'meeting:meeting:minute', 'meeting:item:add', 'meeting:item:move', 'meeting:item:remove']) AS op;
