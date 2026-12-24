-- Every project op on a project that exists judges its power
-- over that project's own circle, read from the project
-- itself by `project.owning`, the body's save's, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the project's.
SELECT circle_person.register_owning(op, 'project.owning(jsonb)', 'project')
FROM unnest(ARRAY['project:project:archive', 'project:project:budget', 'project:project:icon', 'project:milestone:add', 'project:milestone:complete']) AS op;
