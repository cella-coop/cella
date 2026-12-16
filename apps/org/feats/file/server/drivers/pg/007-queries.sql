-- The file feat's published query (architecture.md, "Queries in SQL"):
-- each file the coop keeps, its id and retention class, as its reader
-- reads it, under its row-level policy, which a graft joining the file
-- feat reads it through, never its table (architecture.md, "Permission
-- propagation").
CREATE VIEW file.kept WITH (security_invoker = true) AS
SELECT f.id, f.class, f.circle
FROM file.file f;

COMMENT ON VIEW file.kept IS 'query: each file the coop keeps, its id and retention class';

GRANT SELECT ON file.kept TO cella_app, cella_guards;
