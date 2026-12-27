-- A query (architecture/package.md, "Queries in SQL"): each worker its reader
-- reads, their address and their circle, by which a command loads
-- one as its reader. It reads as its reader, so one they cannot read
-- is none, as one not there is.
CREATE VIEW employment.readable WITH (security_invoker = true) AS
SELECT w.address, w.circle FROM employment.worker w;

COMMENT ON VIEW employment.readable IS 'query: each worker its reader reads, their address and their circle';

GRANT SELECT ON employment.readable TO cella_app;
