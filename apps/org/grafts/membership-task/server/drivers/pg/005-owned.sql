-- Every op of this graft's on a task that exists judges its power
-- over that task's own circle, read from the task itself, never over
-- a circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the task's.

-- membership-task:task:assign: the owning circle of the task
-- the payload's `task` names, as the end it binds is read, by
-- `membership_task.owning(id)`.
CREATE FUNCTION membership_task.owning_task(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT membership_task.owning(owning_task.payload ->> 'task');
END;

SELECT circle_person.register_owning(op, 'membership_task.owning_task(jsonb)', 'membership-task')
FROM unnest(ARRAY['membership-task:task:assign']) AS op;
