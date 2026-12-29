-- A query (architecture/package.md, "Queries in SQL"): each task its reader
-- reads, its id and its circle, by which a command loads one as its
-- reader. It reads as its reader, so one they cannot read is none,
-- as one not there is.
CREATE VIEW task.readable WITH (security_invoker = true) AS
SELECT t.id, t.circle FROM task.task t;

COMMENT ON VIEW task.readable IS 'query: each task its reader reads, its id and its circle';

GRANT SELECT ON task.readable TO cella_app;
