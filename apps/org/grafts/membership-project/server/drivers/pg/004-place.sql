-- Who runs a project day to day, its lead and its members, independent
-- of who wrote its log: at most one lead, as many members as join it,
-- both active members as membership-task's assignee is one. They are no
-- table of the graft's: each holds a role template it registers here by
-- a tenure naming the project, `projects/<id>`, in the project's circle,
-- seated and ended by core's published tenure write (index.md, "Roles").
-- The last placing written replaces the whole of it.
SELECT circle.register_role('project-lead', 'Project lead', 'leads the project the tenure is held for, day to day', 1, 'membership-project');
SELECT circle.register_role('project-member', 'Project member', 'works on the project the tenure is held for', NULL, 'membership-project');

-- Its WHENs are membership-project's rules, shared/models/rules.ts,
-- compiled by its driver, and its THENs their words;
-- _tests/conformance.test.ts holds them
-- equal.

-- membership-project:project:place — the project it names exists and is
-- live, and each person it names, the lead first and then the members in
-- their order, is an active member on the verdict date: a project's
-- members are active members.
CREATE FUNCTION membership_project.places(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no project ' || coalesce(w.project::text, 'none') || '. Name a project the coop holds.'
    WHEN p.archived IS NOT NULL THEN coalesce(p.id::text, 'none') || ' was archived on ' || coalesce(p.archived::text, 'none') || '. Set the members of a live project.'
    WHEN i.member IS NOT NULL THEN 'a project member named is no active member: a project''s members are active members. Place active members of the coop alone.'
  END
  FROM (SELECT payload ->> 'project' AS project) w
  LEFT JOIN project.portfolio p ON p.id = w.project
  LEFT JOIN LATERAL (
    SELECT n.member
    FROM (
      SELECT payload ->> 'lead' AS member, 0::bigint AS at
      UNION ALL
      SELECT m.member, m.at FROM jsonb_array_elements_text(coalesce(payload -> 'members', '[]')) WITH ORDINALITY m(member, at)
    ) n
    WHERE n.member IS NOT NULL AND NOT membership.active(n.member, cella.verdict_date())
    ORDER BY n.at
    LIMIT 1
  ) i ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-project:project:place', 'membership_project.places(jsonb)', 'membership-project');

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the project's circle, read from the project by the id the payload's `project`
-- names through project's published query, `project.portfolio`, never its table, null
-- where there is none, so circle-person's guard judges manage-project over the
-- circle the project is in, and not only over the one the payload names.
CREATE FUNCTION membership_project.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM project.portfolio r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('membership-project:project:place', 'project', 'membership_project.owning(text)', 'manage-project', 'membership-project');
