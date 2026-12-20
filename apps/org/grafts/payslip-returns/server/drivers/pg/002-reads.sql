-- Each worker's share by salary reads as their part does: the worker, and
-- whoever distributes the surplus. The division runs as its owner over
-- every salary, so each share it shows is the one the approval will make,
-- whoever reads it, and keeps of them only the parts its reader reads, so
-- called alone it shows no more than the view.
ALTER FUNCTION payslip_returns.division(text) SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION payslip_returns.division(text) IS 'audience: shared: a share that needs every salary to divide, it keeps each part for the reader the personal row opens it to';
-- The guards' role calls it too: `divides`, approval's guard, divides
-- again to compare, and `work_share`, which the guards read, calls it.
REVOKE EXECUTE ON FUNCTION payslip_returns.division(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payslip_returns.division(text) TO cella_app, cella_guards;

-- Each worker's share before an approval is a release by right: it reads
-- as its owner, since a worker reads their share whoever reads the
-- distribution, and keeps each for the readers its own test opens it to,
-- reading the distribution through returns' published query as its
-- owner, never returns' table: Postgres reads a reader's query nested in
-- an owner's view as the view's reader, and in a definer function as its
-- owner.
ALTER FUNCTION payslip_returns.work_shares() SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION payslip_returns.work_shares() IS 'audience: shared: a share that needs every salary to divide, it keeps each worker''s for the readers of the distribution, the worker and a graft''s reach';
REVOKE EXECUTE ON FUNCTION payslip_returns.work_shares() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payslip_returns.work_shares() TO cella_app, cella_guards;
