-- The queries the grafts joining membership read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
-- "Permission propagation").

-- Each member and invitee, their status and the days it changed.
CREATE VIEW membership.roster WITH (security_invoker = true) AS
SELECT t.circle, t.address, t.status, t.since, t.shares, t.invited, t.applied, t.suspended, t.reinstated, t.exited, t.exit
FROM membership.member t;

GRANT SELECT ON membership.roster TO cella_app, cella_guards;
