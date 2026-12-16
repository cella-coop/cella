-- Filing a task under a project is editing the task, so it needs
-- edit-task; the membership feat's guard checks that the actor holds
-- it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('project-task:task:file', 'edit-task', NULL, 'project-task');

-- A filing binds its project too, and so does a task made already in a
-- project (`within`, task's creation naming its `project`), so each needs
-- manage-project over the project's circle as well: the project's owning
-- circle, read from the project by the id the payload's `project` names,
-- null where there is none. circle-person's guard judges the task's
-- circle first, then this one; a task made in no project binds none.
CREATE FUNCTION project_task.bound(project text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM project.portfolio p WHERE p.id = bound.project;
END;

SELECT circle_person.register_binding('project-task:task:file', 'project', 'project_task.bound(text)', 'manage-project', 'project-task');
SELECT circle_person.register_binding('task:task:create', 'project', 'project_task.bound(text)', 'manage-project', 'project-task');
