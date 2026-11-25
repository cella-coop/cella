-- Assigning a task is editing it, so it needs edit-task; the membership
-- feat's guard checks that the actor holds it.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('membership-task:task:assign', 'edit-task', NULL, 'membership-task');

-- membership-task:task:assign — the task it names exists. The graft's
-- trigger refuses a missing task where a row is written; this refuses
-- one where none is, taking a task from whoever had it.
CREATE FUNCTION membership_task.assigns(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'no task ' || coalesce(payload ->> 'task', 'is named')
  WHERE NOT EXISTS (SELECT FROM task.task t WHERE t.id = payload ->> 'task');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('membership-task:task:assign', 'membership_task.assigns(jsonb)', 'membership-task');
