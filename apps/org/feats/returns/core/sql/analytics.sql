-- The returns feat's analytical contract: each distribution and its
-- split, the terms adopted, and each distribution's parts summed by basis.
-- A worker's part is theirs, so no row is one worker's.
CREATE VIEW returns.distributions AS
SELECT d.id, d.year, cella.minor(d.surplus) AS surplus, d.basis, d.approved, d.distributed, d.circle
FROM returns.distribution d;
COMMENT ON VIEW returns.distributions IS 'audience: scoped by circle';

CREATE VIEW returns.shares AS
SELECT s.distribution, s.kind, s.percent, cella.minor(s.amount) AS amount, s.circle
FROM returns.share s;
COMMENT ON VIEW returns.shares IS 'audience: scoped by circle';

CREATE VIEW returns.terms_adopted AS
SELECT t.id, t."from", t.salary, t.hours, t.equal, t.capital, t.interest, t.adopted, t.circle
FROM returns.terms t;
COMMENT ON VIEW returns.terms_adopted IS 'audience: scoped by circle';

-- A distribution's parts are in its currency, so each sums like with
-- like.
CREATE VIEW returns.parts AS
SELECT p.distribution, p.basis, count(*)::bigint AS workers,
       coalesce(sum(p.quantity), 0)::bigint AS quantity, coalesce(sum(cella.minor(p.amount)), 0)::bigint AS amount
FROM returns.part p
GROUP BY p.distribution, p.basis;
COMMENT ON VIEW returns.parts IS 'audience: shared by distribution, basis';

-- Each worker's part of each distribution, by basis, which the port reads
-- to withhold a basis too few workers or one or two of them take, and no
-- report reads.
CREATE VIEW returns.parts_contributions AS
SELECT p.distribution, p.basis, p.worker AS person, p.circle, coalesce(sum(cella.minor(p.amount)), 0)::bigint AS amount
FROM returns.part p
GROUP BY p.distribution, p.basis, p.worker, p.circle;
COMMENT ON VIEW returns.parts_contributions IS 'audience: contributions to returns.parts, read by returns';
COMMENT ON COLUMN returns.parts_contributions.person IS 'personal: whose part it is, which only the port reads';
