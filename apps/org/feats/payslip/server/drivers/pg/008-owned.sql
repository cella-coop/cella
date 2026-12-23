-- Every payslip op on a run that exists judges its power over
-- that run's own circle, read from the run itself, never over a
-- circle its payload names: core's guard on the power reads it
-- (`circle_person.register_owning`), so a payload naming another
-- circle is refused where the actor holds no power over the run's.

-- payslip:run:approve and pay: the owning circle of the run the
-- payload's `month` names.
CREATE FUNCTION payslip.owning_run(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM payslip.run r WHERE r.month = (owning_run.payload ->> 'month');
END;

SELECT circle_person.register_owning(op, 'payslip.owning_run(jsonb)', 'payslip')
FROM unnest(ARRAY['payslip:run:approve', 'payslip:run:pay']) AS op;
