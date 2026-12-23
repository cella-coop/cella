-- Every op of this graft's on a project that exists judges its power
-- over that project's own circle, read from the project itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the project's.

-- membership-project:project:place, membership-project:project:share:
-- the owning circle of the project the payload's `project`
-- names, as the end a placement binds is read, by
-- `membership_project.owning(id)`.
CREATE FUNCTION membership_project.owning_project(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT membership_project.owning(owning_project.payload ->> 'project');
END;

SELECT circle_person.register_owning(op, 'membership_project.owning_project(jsonb)', 'membership-project')
FROM unnest(ARRAY['membership-project:project:place', 'membership-project:project:share']) AS op;
