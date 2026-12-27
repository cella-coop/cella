-- A query (architecture/package.md, "Queries in SQL"): each invoice its reader
-- reads, its id and its circle, by which a command loads one as its
-- reader. It reads as its reader, so one they cannot read is none,
-- as one not there is.
CREATE VIEW invoice.readable WITH (security_invoker = true) AS
SELECT i.id, i.circle FROM invoice.invoice i;

COMMENT ON VIEW invoice.readable IS 'query: each invoice its reader reads, its id and its circle';

GRANT SELECT ON invoice.readable TO cella_app;
