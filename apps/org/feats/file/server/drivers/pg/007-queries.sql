-- The file feat's published query (architecture/package.md, "Queries in SQL"):
-- each file the coop keeps, its id, retention class and blob, as its reader
-- reads it, under its row-level policy, which a graft joining the file
-- feat reads it through, never its table (architecture/grafts.md, "Permission
-- propagation").
CREATE VIEW file.kept WITH (security_invoker = true) AS
SELECT f.id, f.class, f.circle, f.blob
FROM file.file f;

COMMENT ON VIEW file.kept IS 'query: each file the coop keeps, its id, retention class and blob, whose particulars blob.held serves behind it';

GRANT SELECT ON file.kept TO cella_app, cella_guards;
