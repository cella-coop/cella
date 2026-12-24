-- Every op of this graft's on a worker that exists judges its power
-- over that worker's own circle, read from the worker itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the worker's.

-- employment-membership:candidacy:open: the owning circle of the
-- worker the payload's `worker` names, as the end it binds is read,
-- by `employment_membership.owning(id)`.
CREATE FUNCTION employment_membership.owning_worker(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT employment_membership.owning(owning_worker.payload ->> 'worker');
END;

SELECT circle_person.register_owning(op, 'employment_membership.owning_worker(jsonb)', 'employment-membership')
FROM unnest(ARRAY['employment-membership:candidacy:open']) AS op;
