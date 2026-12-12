-- A task's custom fields, core field's: a task takes those of its socket's
-- types defined on `tasks` in its circle, each value set by field's own
-- command on the task's Ref, `tasks/<id>` (field's index.md, "Field
-- socket"). Task plugs the socket for its tasks, naming the types they
-- accept, every one of core's but ref, and edit-task, its own power:
-- whoever edits a task sets its fields.

-- A task's owning circle, and the person it concerns, none: a task is the
-- coop's. Null for no such task.
CREATE FUNCTION task.holding(id text) RETURNS jsonb
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT jsonb_build_object('circle', t.circle, 'subject', NULL)
  FROM task.task t
  WHERE t.id = holding.id;
END;

SELECT field.lets_fields('tasks', ARRAY['text', 'number', 'money', 'date'], 'edit-task','task.holding(text)', 'task');
