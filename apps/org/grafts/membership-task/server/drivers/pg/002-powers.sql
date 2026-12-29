-- Assigning a task is editing it, so it needs edit-task; the membership
-- feat's guard checks that the actor holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership-task:task:assign', 'edit-task', NULL, 'membership-task');

-- Its WHENs are membership-task's rules, shared/models/rules.ts,
-- compiled by its driver, and its THENs their words;
-- _tests/conformance.test.ts holds them
-- equal.

-- membership-task:task:assign — the task it names exists. The graft's
-- trigger refuses a missing task where a row is written; this refuses
-- one where none is, taking a task from whoever had it.
CREATE FUNCTION membership_task.assigns(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN t.id IS NULL THEN 'no task ' || coalesce(w.task::text, 'none') || '. Name a task the coop holds.'
  END
  FROM (SELECT payload ->> 'task' AS task) w
  LEFT JOIN task.worklist t ON t.id = w.task;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-task:task:assign', 'membership_task.assigns(jsonb)', 'membership-task');

-- An assignment binds no record past its task but a member, which is no
-- end, as a person is: it registers no end, and is judged over the
-- task's circle alone (architecture/grafts.md, "Permission propagation").
SELECT circle_person.register_unbound('membership-task:task:assign', 'member', 'membership-task');

-- Its record's own feat is an end too (architecture/grafts.md, "Permission
-- propagation"): the task's circle, read from the task by the id the payload's `task`
-- names through task's published query, `task.worklist`, never its table, null
-- where there is none, so circle-person's guard judges edit-task over the
-- circle the task is in, and not only over the one the payload names.
CREATE FUNCTION membership_task.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM task.worklist r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('membership-task:task:assign', 'task', 'membership_task.owning(text)', 'edit-task', 'membership-task');
