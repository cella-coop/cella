-- A query (architecture/package.md, "Queries in SQL"): each project its
-- reader reads, its id, its circle and the day it was archived, by
-- which a command loads one as its reader. It reads as its reader,
-- so one they cannot read is none, as one not there is.
CREATE VIEW project.readable WITH (security_invoker = true) AS
SELECT p.id, p.circle, p.archived FROM project.project p;

COMMENT ON VIEW project.readable IS 'query: each project its reader reads, its id, its circle and the day it was archived';

GRANT SELECT ON project.readable TO cella_app;
