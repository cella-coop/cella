-- The queries the grafts joining returns read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture.md,
-- "Permission propagation").

-- Each returns terms adopted, the policy it copies and the day it applies
-- from.
CREATE VIEW returns.adopted_terms WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.policy, t."from", t.salary, t.hours, t.equal, t.capital, t.adopted, t.interest, t.body
FROM returns.terms t;

-- Each year's distribution, drafted, approved and distributed.
CREATE VIEW returns.drafted WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.year, t.currency, t.surplus, t.basis, t.approved, t.distributed, t.body
FROM returns.distribution t;

GRANT SELECT ON returns.adopted_terms, returns.drafted TO cella_app, cella_guards;

-- Each worker's part of a distribution's work share, by its basis.
CREATE VIEW returns.allotted WITH (security_invoker = true) AS
SELECT t.circle, t.distribution, t.worker, t.basis, t.quantity, t.paid_in, t.amount
FROM returns.part t;

GRANT SELECT ON returns.allotted TO cella_app, cella_guards;
