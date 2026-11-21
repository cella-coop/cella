-- Each worker's share by time worked, before the approval makes it a
-- part, reads as their part does: the worker, and whoever distributes the
-- surplus. The division runs as its owner over everyone's approved time,
-- so each share it shows is the one the approval will make, whoever reads
-- it, and keeps of them only the parts its reader reads, so called alone
-- it shows no more than the view.
ALTER FUNCTION patronage_timesheet.division(text) SECURITY DEFINER SET search_path = pg_catalog, pg_temp;
COMMENT ON FUNCTION patronage_timesheet.division(text) IS 'audience: shared: a share that needs every worker''s time to divide, it keeps each part for the reader the personal row opens it to';
-- The guards' role calls it too: `divides`, approval's guard, divides
-- again to compare, and `time_share`, which the guards read, calls it.
REVOKE EXECUTE ON FUNCTION patronage_timesheet.division(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION patronage_timesheet.division(text) TO cella_app, cella_guards;

CREATE VIEW patronage_timesheet.time_share AS
SELECT d.id AS distribution, v.worker AS member, v.quantity AS minutes, v.cents AS amount
FROM patronage.distribution d
CROSS JOIN LATERAL patronage_timesheet.division(d.id) v
WHERE (SELECT cella.sees('patronage')) OR d.circle = ANY ((SELECT cella.circles('patronage'))::text[]) OR v.worker = cella.reader() OR cella.reaches('patronage', v.worker);
COMMENT ON VIEW patronage_timesheet.time_share IS 'audience: shared: a share that needs every worker''s time to divide, it keeps each worker''s for the readers their personal row opens it to';

GRANT SELECT ON patronage_timesheet.time_share TO cella_app, cella_guards;
