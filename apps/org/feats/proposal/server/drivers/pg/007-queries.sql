-- The queries the grafts joining proposal read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture.md,
-- "Permission propagation").

-- Each proposal, its state and the motion that took it up. Its latest
-- revision is proposal.latest, a query too.
CREATE VIEW proposal.filed WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.title, t.joint, t.state, t.created, t.opened, t.ended, t.motion, t.adopted, t.body
FROM proposal.proposal t;

-- Each revision of a proposal, its number and the hash of its content.
CREATE VIEW proposal.revisions WITH (security_invoker = true) AS
SELECT t.circle, t.proposal, t.n, t.id, t.revised, t.note, t.snapshot, t.canonical, t.hash
FROM proposal.revision t;

GRANT SELECT ON proposal.filed, proposal.revisions TO cella_app, cella_guards;
