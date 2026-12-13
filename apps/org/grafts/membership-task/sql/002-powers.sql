-- Assigning a task is editing it, so it needs edit-task; the membership
-- feat's guard checks that the actor holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership-task:task:assign', 'edit-task', NULL, 'membership-task');

-- Its WHENs are membership-task's rules, ts/shared/models/rules.ts,
-- compiled by its driver; ts/_tests/conformance.test.ts holds them
-- equal.

-- membership-task:task:assign — the task it names exists. The graft's
-- trigger refuses a missing task where a row is written; this refuses
-- one where none is, taking a task from whoever had it.
CREATE FUNCTION membership_task.assigns(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN t.id IS NULL THEN 'no task ' || coalesce(w.task, 'is named')
  END
  FROM (SELECT payload ->> 'task' AS task) w
  LEFT JOIN task.task t ON t.id = w.task;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-task:task:assign', 'membership_task.assigns(jsonb)', 'membership-task');
