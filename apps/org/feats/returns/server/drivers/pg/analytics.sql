-- The returns feat's analytical contract: each distribution and its
-- split, the terms adopted, and each distribution's parts summed by basis.
-- A worker's part is theirs, so no row is one worker's.
CREATE VIEW returns.distributions AS
SELECT d.id, d.year, cella.minor(d.surplus) AS surplus, d.basis, d.approved, d.distributed, d.circle, d.currency::text AS currency
FROM returns.distribution d;
COMMENT ON VIEW returns.distributions IS 'audience: scoped by circle';
COMMENT ON COLUMN returns.distributions.surplus IS 'money: currency';

CREATE VIEW returns.shares AS
SELECT s.distribution, s.kind, s.percent, cella.minor(s.amount) AS amount, s.circle, d.currency::text AS currency
FROM returns.share s
JOIN returns.distribution d ON d.id = s.distribution;
COMMENT ON VIEW returns.shares IS 'audience: scoped by circle';
COMMENT ON COLUMN returns.shares.amount IS 'money: currency';

CREATE VIEW returns.terms_adopted AS
SELECT t.id, t."from", t.salary, t.hours, t.equal, t.capital, t.interest, t.adopted, t.circle
FROM returns.terms t;
COMMENT ON VIEW returns.terms_adopted IS 'audience: scoped by circle';

-- A distribution's parts are in its currency, so each sums like with
-- like. A quantity by pay is money in the currency it was paid in,
-- `paid_in`, which need not be the distribution's, so the quantities are
-- summed by it too; minutes and equal parts name none.
CREATE VIEW returns.parts AS
SELECT p.distribution, p.basis, count(*)::bigint AS workers,
       coalesce(sum(p.quantity), 0)::bigint AS quantity, p.paid_in::text AS paid_in,
       coalesce(sum(cella.minor(p.amount)), 0)::bigint AS amount, d.currency::text AS currency
FROM returns.part p
JOIN returns.distribution d ON d.id = p.distribution
GROUP BY p.distribution, p.basis, p.paid_in::text, d.currency::text;
COMMENT ON VIEW returns.parts IS 'audience: shared by distribution, basis, paid_in, currency';
COMMENT ON COLUMN returns.parts.quantity IS 'money: paid_in';
COMMENT ON COLUMN returns.parts.amount IS 'money: currency';

-- Each worker's part of each distribution, by basis, its quantity and its
-- amount, which the port reads to withhold a basis too few workers or one
-- or two of them take on either, and no report reads.
CREATE VIEW returns.parts_contributions AS
SELECT p.distribution, p.basis, p.paid_in::text AS paid_in, d.currency::text AS currency, p.worker AS person, p.circle,
       coalesce(sum(p.quantity), 0)::bigint AS quantity,
       coalesce(sum(cella.minor(p.amount)), 0)::bigint AS amount
FROM returns.part p
JOIN returns.distribution d ON d.id = p.distribution
GROUP BY p.distribution, p.basis, p.paid_in::text, d.currency::text, p.worker, p.circle;
COMMENT ON VIEW returns.parts_contributions IS 'audience: contributions to returns.parts, read by returns; floor 5 contributors, largest 50%, two 80%';
COMMENT ON COLUMN returns.parts_contributions.person IS 'personal: whose part it is, which only the port reads';
