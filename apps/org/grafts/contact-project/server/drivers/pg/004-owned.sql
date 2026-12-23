-- Every op of this graft's on a project that exists judges its power
-- over that project's own circle, read from the project itself, never
-- over a circle its payload names: core's guard on the power reads
-- it (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the project's.

-- contact-project:project:link: the owning circle of the project
-- the payload's `project` names, through project's `project.portfolio`.
CREATE FUNCTION contact_project.owning_project(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM project.portfolio p WHERE p.id = (owning_project.payload ->> 'project');
END;

SELECT circle_person.register_owning(op, 'contact_project.owning_project(jsonb)', 'contact-project')
FROM unnest(ARRAY['contact-project:project:link']) AS op;
