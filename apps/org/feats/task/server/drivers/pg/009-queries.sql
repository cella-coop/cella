-- The task feat's published query (architecture/package.md, "Queries in SQL"):
-- each task as its reader reads it, under its row-level policies, which a
-- graft joining the task feat reads it through, never its table; a
-- guard, run as cella_guards, reads the whole through it (architecture/grafts.md,
-- "Permission propagation").
CREATE VIEW task.worklist WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.title, t.status, t.priority, t.due, t.created, t.completed
FROM task.task t;

COMMENT ON VIEW task.worklist IS 'query: each task, its circle, title, status, priority, due day, and the days it was created and completed';

GRANT SELECT ON task.worklist TO cella_app, cella_guards;
