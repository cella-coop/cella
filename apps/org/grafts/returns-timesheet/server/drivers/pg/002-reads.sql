-- Each worker's share by time worked, before the approval makes it a
-- part, reads as their part does: the worker, and whoever distributes the
-- surplus. The division runs as its owner over everyone's approved time,
-- so each share it shows is the one the approval will make, whoever reads
-- it, and keeps of them only the parts its reader reads, so called alone
-- it shows no more than the view.
ALTER FUNCTION returns_timesheet.division(text) SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION returns_timesheet.division(text) IS 'audience: shared: a share that needs every worker''s time to divide, it keeps each part for the reader the personal row opens it to';
-- The guards' role calls it too: `divides`, approval's guard, divides
-- again to compare, and `time_share`, which the guards read, calls it.
REVOKE EXECUTE ON FUNCTION returns_timesheet.division(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION returns_timesheet.division(text) TO cella_app, cella_guards;

-- Each worker's share before an approval is a release by right: it reads
-- as its owner, since a worker reads their share whoever reads the
-- distribution, and keeps each for the readers its own test opens it to:
-- its worker, a reader of the distribution, a graft's reach and a write.
-- It reads the distribution through returns' published query as its
-- owner, never returns' table: Postgres reads a reader's query nested in
-- an owner's view as the view's reader, and in a definer function as its
-- owner. `time_share` reads it as its reader.
CREATE FUNCTION returns_timesheet.time_shares()
RETURNS TABLE (distribution text, member text, minutes bigint, amount bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT d.id, v.worker, v.quantity, v.cents
  FROM returns.drafted d
  CROSS JOIN LATERAL returns_timesheet.division(d.id) v
  WHERE (SELECT circle.whole()) OR d.circle = ANY ((SELECT cella.circles('returns'))::text[]) OR v.worker = cella.reader() OR cella.reaches('returns', v.worker);
END;
COMMENT ON FUNCTION returns_timesheet.time_shares() IS 'audience: shared: a share that needs every worker''s time to divide, it keeps each worker''s for the readers of the distribution, the worker and a graft''s reach';
REVOKE EXECUTE ON FUNCTION returns_timesheet.time_shares() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION returns_timesheet.time_shares() TO cella_app, cella_guards;

CREATE VIEW returns_timesheet.time_share WITH (security_invoker = true) AS
SELECT s.distribution, s.member, s.minutes, s.amount
FROM returns_timesheet.time_shares() s;

GRANT SELECT ON returns_timesheet.time_share TO cella_app, cella_guards;
