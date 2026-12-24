-- Every motion op on a motion that exists judges its power over
-- that motion's own circle, read from the motion itself, never over
-- a circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the motion's.

-- motion:message:post and motion:motion:close: the owning circle of
-- the motion the payload's `motion` names.
CREATE FUNCTION motion.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM motion.motion r WHERE r.id = (owning.payload ->> 'motion');
END;

SELECT circle_person.register_owning(op, 'motion.owning(jsonb)', 'motion')
FROM unnest(ARRAY['motion:message:post', 'motion:motion:close']) AS op;
