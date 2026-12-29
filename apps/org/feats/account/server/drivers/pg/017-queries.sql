-- The queries the grafts joining account read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a record only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
-- "Permission propagation").

-- Each capital terms adopted, the policy it copies and the day it applies
-- from.
CREATE VIEW account.adopted_terms WITH (security_invoker = true) AS
SELECT t.circle, t.id, t.policy, t."from", t.currency, t.share, t.minimum, t.instalments, t.delay, t.repayments, t.adopted, t.body, t.interest
FROM account.terms t;

GRANT SELECT ON account.adopted_terms TO cella_app, cella_guards;

-- The chart's and the books' published queries (architecture/package.md,
-- "Queries in SQL"): each account, held or not, each month of the books,
-- each rubric of the statements and each of the statutes' capital terms,
-- as their reader reads them, under their row-level policies,
-- which a graft joining the account feat reads it through, never its
-- tables (architecture/grafts.md, "Permission propagation").
CREATE VIEW account.accounts WITH (security_invoker = true) AS
SELECT a.code, a.label, a.kind, a.parent, a.holder, a.cash, a.frozen, a.circle
FROM account.account a;

COMMENT ON VIEW account.accounts IS 'query: each account of the chart, held or not, its kind, parent and holder and whether it is frozen, as its reader reads it';

CREATE VIEW account.months WITH (security_invoker = true) AS
SELECT p.month, p.closed, p.circle
FROM account.period p;

COMMENT ON VIEW account.months IS 'query: each month of the books and the day it closed, if it has';

-- Each rubric of each statement's sheet, a registry every reader reads
-- alike, as the statements are the same for every reader.
CREATE VIEW account.sheets WITH (security_invoker = true) AS
SELECT r.id, r.sheet, r.n, r.kind, r.label, r.side, r.adds, r.subtracts
FROM account.rubric r;

COMMENT ON VIEW account.sheets IS 'query: each rubric of each statement''s sheet, the same for every reader';

-- Each of the statutes' capital terms adopted, the clauses a share's
-- value and its subscription and repayment are read from.
CREATE VIEW account.adopted WITH (security_invoker = true) AS
SELECT t.id, t."from" AS applies, t.currency, t.share, t.minimum, t.instalments, t.delay, t.repayments, t.policy, t.adopted, t.circle
FROM account.terms t;

COMMENT ON VIEW account.adopted IS 'query: each of the statutes'' capital terms adopted, the day they apply from, the value of a share and the terms of subscribing and repaying it and the policy they copy';

GRANT SELECT ON account.accounts, account.months, account.sheets, account.adopted TO cella_app, cella_guards;

-- An entry check reads its month FOR SHARE, so a post and a concurrent
-- close are serialised, and Postgres asks UPDATE of a locking read
-- through a view: the view lets the app role update nothing it cannot
-- already, since `account:period:close` writes the period itself.
GRANT UPDATE (closed) ON account.months TO cella_app;

-- Its guard query: every account of the chart, held or not, with its
-- kind and whether it holds cash, as its owner reads it, for a guard
-- that judges an entry's accounts past what any reader reads. Only
-- cella_guards reads it.
CREATE VIEW account.whole_chart AS
SELECT a.code, a.kind, a.cash
FROM account.account a;

COMMENT ON VIEW account.whole_chart IS 'guard query: every account of the chart, held or not, its kind and whether it holds cash';

GRANT SELECT ON account.whole_chart TO cella_guards;
