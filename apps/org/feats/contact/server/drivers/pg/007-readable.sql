-- A query (architecture/package.md, "Queries in SQL"): each contact its reader
-- reads, its id and its circle, by which a command loads one as its
-- reader. It reads as its reader, so one they cannot read is none,
-- as one not there is.
CREATE VIEW contact.readable WITH (security_invoker = true) AS
SELECT c.id, c.circle FROM contact.contact c;

COMMENT ON VIEW contact.readable IS 'query: each contact its reader reads, its id and its circle';

GRANT SELECT ON contact.readable TO cella_app;
