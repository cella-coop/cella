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

-- It reads the distribution's table as its owner, never `returns.drafted`:
-- Postgres reads a reader's query nested in an owner's view as the view's
-- reader, and a worker reads their share whoever reads the distribution
-- (tools/joined.mjs).
CREATE OR REPLACE VIEW payslip_returns.work_share AS
SELECT d.id AS distribution, v.worker AS member, v.quantity AS basis, v.cents AS amount, v.paid_in, d.currency::text AS currency
FROM returns.distribution d
CROSS JOIN LATERAL payslip_returns.division(d.id) v
WHERE v.basis = 'salary'
  AND ((SELECT cella.sees('returns')) OR d.circle = ANY ((SELECT cella.circles('returns'))::text[]) OR v.worker = cella.reader() OR cella.reaches('returns', v.worker));
COMMENT ON VIEW payslip_returns.work_share IS 'audience: shared: a share that needs every salary to divide, it keeps each worker''s for the readers their personal row opens it to';
