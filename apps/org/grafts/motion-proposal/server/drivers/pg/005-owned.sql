-- Every op of this graft's on a motion that exists judges its power
-- over that motion's own circle, read from the motion itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the motion's.

-- motion-proposal:proposal:consider: the owning circle of the motion
-- the payload's `motion` names, as the end it binds is read, by
-- `motion_proposal.owning(id)`.
CREATE FUNCTION motion_proposal.owning_motion(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT motion_proposal.owning(owning_motion.payload ->> 'motion');
END;

SELECT circle_person.register_owning(op, 'motion_proposal.owning_motion(jsonb)', 'motion-proposal')
FROM unnest(ARRAY['motion-proposal:proposal:consider']) AS op;
