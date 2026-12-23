-- Every task op on a task that exists judges its power over that
-- task's own circle, read from the task itself by `task.owning`,
-- the body's save's, never over a circle its payload names: core's
-- guard on the power reads it (`circle_person.register_owning`),
-- so a payload naming another circle is refused where the actor
-- holds no power over the task's.
SELECT circle_person.register_owning(op, 'task.owning(jsonb)', 'task')
FROM unnest(ARRAY['task:task:move', 'task:task:complete', 'task:task:set']) AS op;
