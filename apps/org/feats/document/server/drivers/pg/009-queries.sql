-- The queries the grafts joining document read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture.md,
-- "Permission propagation").

-- Each document, by its id and title.
CREATE VIEW document.written WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.title, t.embeds
FROM document.document t;

-- Each version of a document, its number and the hash of its content.
CREATE VIEW document.versions WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.document, t.n, t.saved, t.snapshot, t.canonical, t.hash, t.plain, t.frontier, t.vv
FROM document.version t;

GRANT SELECT ON document.written, document.versions TO cella_app, cella_guards;
