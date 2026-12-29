-- The queries the grafts joining document read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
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

-- Each adoption of a version, by its document, on the day and at the
-- receipt it was made, which document-motion reads to say when the
-- version a motion asks to adopt was adopted.
CREATE VIEW document.adoptions WITH (security_invoker = true) AS
SELECT t.circle, t.n, t.receipt, t.document, t.version, t.base, t.adopted
FROM document.adoption t;

COMMENT ON VIEW document.adoptions IS 'query: each adoption of a version of a document, its base, its day and its receipt';

-- Each document generated from a circle's policies, that circle and its
-- template, which document-motion reads to regenerate it as a motion
-- changes the circle's policies.
CREATE VIEW document.generating WITH (security_invoker = true) AS
SELECT t.document, t.circle, t.template
FROM document.generated t;

COMMENT ON VIEW document.generating IS 'query: each document generated from a circle''s policies, the circle and its template';

GRANT SELECT ON document.adoptions, document.generating TO cella_app, cella_guards;
