-- A task's custom fields, core field's: a task takes those of its socket's
-- types defined on `tasks` in its circle, each value set by a fill, on
-- the task's Ref, `tasks/<id>`, in its circle (field's index.md,
-- "Writes").

-- Its WHENs are task's rules, core/ts/shared/models/rules.ts, compiled by
-- its driver, but its ELSE, core field's check, which it marks sqlOnly;
-- core/ts/_tests/conformance.test.ts holds them equal.

-- task:task:fill — whoever edits a task fills a custom field on it: the
-- fill the write made is of a field defined on tasks in the task's
-- circle, holding a value of its type.
CREATE FUNCTION task.fills(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN t.id IS NULL THEN 'no such task'
    ELSE field.unfit(x.filled, 'tasks/' || t.id, t.circle)
  END
  FROM (SELECT payload ->> 'task' AS task, payload ->> 'filled' AS filled) x
  LEFT JOIN task.task t ON t.id = x.task;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('task:task:fill', 'task.fills(jsonb)', 'task');

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('task:task:fill', 'edit-task', NULL, 'task');

-- task:task:fill: the value set or cleared by core field's fold of the
-- write its handler called, `filling`, as its entry keeps it.
CREATE FUNCTION task.fold_fill(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT field.fold_filling(fold_fill.entry -> 'payload');
END;

SELECT cella.lets_fold('task:task:fill', 1, 'task.fold_fill(jsonb)', 'task');
