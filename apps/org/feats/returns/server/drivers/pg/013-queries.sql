-- The queries the grafts joining returns read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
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

-- The returns feat's published queries (architecture/package.md, "Queries in
-- SQL"): each distribution, each share of its split, each of the
-- statutes' terms adopted and each worker's statement, as their reader
-- reads them, under their row-level policies, which a graft joining the
-- returns feat reads it through, never its tables (architecture/grafts.md,
-- "Permission propagation").
CREATE VIEW returns.booked WITH (security_invoker = true) AS
SELECT d.id, d.year, d.currency, d.surplus, d.distributed, d.circle
FROM returns.distribution d;

COMMENT ON VIEW returns.booked IS 'query: each distribution as the books post it, its year, its currency, its surplus and the day it was distributed';

CREATE VIEW returns.split WITH (security_invoker = true) AS
SELECT s.distribution, s.kind, s.amount, s.circle
FROM returns.share s;

COMMENT ON VIEW returns.split IS 'query: each share of a distribution''s split, its kind and amount';

CREATE VIEW returns.adopted WITH (security_invoker = true) AS
SELECT t.id, t."from" AS applies, t.salary, t.hours, t.equal, t.capital, t.interest, t.adopted, t.circle
FROM returns.terms t;

COMMENT ON VIEW returns.adopted IS 'query: each of the statutes'' terms adopted, the year they apply from, their weights and their highest rate of interest';

GRANT SELECT ON returns.booked, returns.split, returns.adopted TO cella_app, cella_guards;

-- Each worker's statement for a year, made with the feat in
-- `001-returns.sql` and reading as its reader since `004-reads.sql`.
COMMENT ON VIEW returns.statement IS 'query: each worker''s statement for a year, their part of the work share in all and by basis';
