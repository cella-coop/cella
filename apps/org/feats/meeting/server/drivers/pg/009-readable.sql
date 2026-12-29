-- A query (architecture/package.md, "Queries in SQL"): each meeting its reader
-- reads, its id and its circle, by which a command loads one as its
-- reader. It reads as its reader, so one they cannot read is none,
-- as one not there is.
CREATE VIEW meeting.readable WITH (security_invoker = true) AS
SELECT m.id, m.circle FROM meeting.meeting m;

COMMENT ON VIEW meeting.readable IS 'query: each meeting its reader reads, its id and its circle';

GRANT SELECT ON meeting.readable TO cella_app;
