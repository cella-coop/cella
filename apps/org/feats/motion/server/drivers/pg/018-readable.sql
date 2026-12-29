-- A query (architecture/package.md, "Queries in SQL"): each motion its reader
-- reads, its id, its circle and its title, by which a command loads
-- one as its reader. It reads as its reader, so one they cannot read
-- is none, as one not there is.
CREATE VIEW motion.readable WITH (security_invoker = true) AS
SELECT d.id, d.circle, d.title FROM motion.motion d;

COMMENT ON VIEW motion.readable IS 'query: each motion its reader reads, its id, its circle and its title';

GRANT SELECT ON motion.readable TO cella_app;
