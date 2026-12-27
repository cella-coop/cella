-- The employment feat's published queries (architecture/package.md, "Queries in
-- SQL"): each worker as their reader reads them, under the worker's own
-- row-level policies, which a graft joining the employment feat reads it
-- through, never its table; a guard, run as cella_guards, reads the whole
-- through it (architecture/grafts.md, "Permission propagation").
CREATE VIEW employment.staff WITH (security_invoker = true) AS
SELECT w.circle, w.address, w.job, w.contract, w.start, w.until, w.minutes, w.hired
FROM employment.worker w;

COMMENT ON VIEW employment.staff IS 'query: each worker''s job, contract, days and weekly minutes, by address';

GRANT SELECT ON employment.staff TO cella_app, cella_guards;

-- Each worker's contract and the days it runs, which
-- employment-membership reads.
CREATE VIEW employment.contracts WITH (security_invoker = true) AS
SELECT w.address, w.start, w.until, w.circle
FROM employment.worker w;

COMMENT ON VIEW employment.contracts IS 'query: each worker''s contract, the day it starts and the day it ends, if it does';

GRANT SELECT ON employment.contracts TO cella_app, cella_guards;
