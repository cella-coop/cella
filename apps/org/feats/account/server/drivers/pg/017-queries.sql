-- The queries the grafts joining account read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture.md,
-- "Permission propagation").

-- Each capital terms adopted, the policy it copies and the day it applies
-- from.
CREATE VIEW account.adopted_terms WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.policy, t."from", t.currency, t.share, t.minimum, t.instalments, t.delay, t.repayments, t.adopted, t.body, t.interest
FROM account.terms t;

GRANT SELECT ON account.adopted_terms TO cella_app, cella_guards;
