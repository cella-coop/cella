-- A run binds the months it reads (architecture/grafts.md, "Permission
-- propagation"): its payload's `months` names each circle the month's
-- time of its payslips' members is kept in, once, as `<month>~<circle>`,
-- which `payslip_timesheet.timed` holds whole, so beside prepare-payroll
-- over the run's own circle core's guard on the power asks approve-time,
-- timesheet's power over a circle's time, over each of those circles, in
-- the list's order, and refuses at the first the generator lacks it
-- over, naming that circle: whoever binds a circle's approved months into
-- a run holds the power to approve them. Judged by timesheet's power and
-- never payslip's, the end asks no payslip enabled in those circles
-- (`circle.ends`).

-- The circle the months `<month>~<circle>` names are kept in, read
-- through timesheet's published query, null where it keeps no time that
-- month.
CREATE FUNCTION payslip_timesheet.kept(months text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM timesheet.periods p WHERE p.month || '~' || p.circle = kept.months LIMIT 1;
END;

SELECT circle_person.register_binding('payslip:run:generate', 'months', 'payslip_timesheet.kept(text)', 'approve-time', 'payslip-timesheet');
